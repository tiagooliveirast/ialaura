import { supabaseAdmin } from '@/lib/supabase/admin'
import { descreverVaga, proximosDias, vagasDisponiveis, type Vaga } from './agenda'
import { atender, type EmpresaIA } from './atendente'
import { lerConhecimento } from './conhecimento'
import { enviarLembretesVencidos } from './lembretes'
import { MODELOS } from './modelos'
import { hojeEm } from '@ialaura/shared'
import { SLUG_TESTE } from './teste-constantes'

const PRAZO_MS = 200_000 // para antes do limite de 300 s da Vercel, para a limpeza sempre rodar

/**
 * Teste de ponta a ponta do agendamento, com a IA de verdade e o banco de verdade,
 * numa empresa de teste separada (nunca na agenda de um cliente).
 * Um "cliente de mentira" conversa com a Laura: marca a visita, recebe o pedido de confirmação da véspera
 * (envio trocado por um gravador), confirma, remarca e desmarca.
 * Nada é enviado pelo WhatsApp. No fim, apaga a conversa, o cliente e as visitas de teste.
 */

export { SLUG_TESTE }

type Sb = ReturnType<typeof supabaseAdmin>

export type Passo = { nome: string; ok: boolean; detalhe: string }
export type ResultadoTeste = {
  ok: boolean
  passos: Passo[]
  conversa: Array<{ autor: 'cliente' | 'laura'; texto: string }>
  duracaoMs: number
}

async function garantirEmpresaTeste(sb: Sb): Promise<EmpresaIA> {
  const conhecimento = {
    nome_assistente: 'Laura',
    tom: 'proximo',
    descricao: 'Empresa de teste automático da IA Laura (não é cliente real).',
    horario: 'Segunda a sábado, das 8h às 18h',
    garantia: '90 dias',
    pagamento: 'Pix, dinheiro ou cartão',
    sabado: true,
    domingo: false,
    teste_automatico: true,
  }
  const { data: existente } = await sb
    .from('empresas')
    .select('id, nome, cidade, uf, fuso, valor_visita_centavos, conhecimento')
    .eq('slug', SLUG_TESTE)
    .maybeSingle<EmpresaIA>()
  if (existente) {
    // Só usa se for mesmo a empresa de teste (marcada). Uma empresa real com esse nome nunca é tocada.
    if ((existente.conhecimento as { teste_automatico?: boolean } | null)?.teste_automatico !== true) {
      throw new Error(`Já existe uma empresa real com o endereço "${SLUG_TESTE}". O teste não roda nela.`)
    }
    return existente
  }

  const { data: nova, error } = await sb
    .from('empresas')
    .insert({
      nome: 'Teste automático da Laura',
      slug: SLUG_TESTE,
      cidade: 'Salvador',
      uf: 'BA',
      valor_visita_centavos: 5000,
      vagas_por_periodo: 3,
      conhecimento,
    })
    .select('id, nome, cidade, uf, fuso, valor_visita_centavos, conhecimento')
    .single<EmpresaIA>()
  if (error || !nova) throw new Error(`Não foi possível criar a empresa de teste: ${error?.message}`)
  await sb.from('servicos').insert([
    { empresa_id: nova.id, nome: 'Conserto de geladeira', aparelho: 'geladeira' },
    { empresa_id: nova.id, nome: 'Conserto de máquina de lavar', aparelho: 'máquina de lavar' },
  ])
  await sb.from('areas_atendimento').insert([{ empresa_id: nova.id, cidade: 'Salvador', bairro: null }])
  return nova
}

async function visitasDoTeste(sb: Sb, empresaId: string, telefone: string) {
  const { data: cliente } = await sb
    .from('clientes')
    .select('id')
    .eq('empresa_id', empresaId)
    .eq('telefone', telefone)
    .maybeSingle<{ id: string }>()
  if (!cliente) return { clienteId: null, visitas: [] as Array<{ id: string; data: string; periodo: string; status: string }> }
  const { data } = await sb
    .from('atendimentos')
    .select('id, data, periodo, status')
    .eq('cliente_id', cliente.id)
    .order('criado_em')
  return { clienteId: cliente.id, visitas: (data ?? []) as Array<{ id: string; data: string; periodo: string; status: string }> }
}

/** Apaga visitas, conversas e clientes da empresa de teste (só dela: o id vem de garantirEmpresaTeste). */
async function limparEmpresaTeste(sb: Sb, empresaId: string) {
  for (const tabela of ['atendimentos', 'conversas', 'clientes'] as const) {
    const { error } = await sb.from(tabela).delete().eq('empresa_id', empresaId)
    if (error) throw new Error(`Não foi possível limpar ${tabela} da empresa de teste: ${error.message}`)
  }
}

export async function testarAgendamento(): Promise<ResultadoTeste> {
  const inicio = Date.now()
  const sb = supabaseAdmin()
  const passos: Passo[] = []
  const falas: ResultadoTeste['conversa'] = []
  const empresa = await garantirEmpresaTeste(sb)
  // Sobra de alguma execução que caiu no meio: a empresa de teste não tem dado real, então limpa tudo dela.
  await limparEmpresaTeste(sb, empresa.id)
  const telefone = `5500${String(Date.now()).slice(-9)}` // número que não existe no WhatsApp
  const { data: conversa, error: erroConversa } = await sb
    .from('conversas')
    .insert({ empresa_id: empresa.id, wa_telefone: telefone })
    .select('id, wa_telefone')
    .single<{ id: string; wa_telefone: string }>()
  if (erroConversa || !conversa) throw new Error(`Não foi possível abrir a conversa de teste: ${erroConversa?.message}`)

  async function cliente(texto: string): Promise<string> {
    if (Date.now() - inicio > PRAZO_MS) throw new Error('O teste passou do tempo (a IA demorou demais para responder).')
    falas.push({ autor: 'cliente', texto })
    await sb.from('mensagens').insert({
      empresa_id: empresa.id,
      conversa_id: conversa!.id,
      direcao: 'entrada',
      autor: 'cliente',
      tipo: 'text',
      conteudo: texto,
    })
    const r = await atender(sb, empresa, conversa!)
    const resposta = r.resposta ?? ''
    falas.push({ autor: 'laura', texto: resposta })
    await sb.from('mensagens').insert({
      empresa_id: empresa.id,
      conversa_id: conversa!.id,
      direcao: 'saida',
      autor: 'ia',
      tipo: 'text',
      conteudo: resposta,
    })
    if (r.passouParaHumano) throw new Error(`A Laura passou para humano sem motivo. Resposta: "${resposta}"`)
    return resposta
  }

  try {
    const dias = proximosDias(hojeEm(empresa.fuso), 8, lerConhecimento(empresa.conhecimento)).filter(
      (d) => d > hojeEm(empresa.fuso),
    )
    const vagas: Vaga[] = await vagasDisponiveis(sb, empresa.id, dias)
    if (vagas.length < 2) throw new Error('A empresa de teste não tem vagas suficientes nos próximos dias.')
    // A primeira a partir de depois de amanhã: assim o lembrete da véspera (às 10h do dia anterior) ainda está no futuro.
    const amanha = dias[0]!
    const primeira = vagas.find((v) => v.data > amanha)
    const segunda = vagas.find((v) => primeira && v.data > primeira.data)
    if (!primeira || !segunda) throw new Error('A empresa de teste não tem vagas em dois dias diferentes depois de amanhã.')

    // 1. Primeiro contato: a Laura responde e oferece ajuda.
    const r1 = await cliente('Oi, boa tarde! Minha geladeira Brastemp parou de gelar. Vocês atendem aqui em Salvador?')
    passos.push({ nome: 'Responde o primeiro contato', ok: r1.trim().length > 10, detalhe: r1.slice(0, 200) })

    // 2. Cliente escolhe o horário e passa os dados; a Laura deve marcar.
    let atual = await visitasDoTeste(sb, empresa.id, telefone)
    const pedido = `Quero marcar sim. Pode ser ${descreverVaga(primeira)}? Meu nome é Cliente de Teste, Rua do Teste, 123, bairro Pituba, perto da padaria.`
    await cliente(pedido)
    for (let i = 0; i < 3; i++) {
      atual = await visitasDoTeste(sb, empresa.id, telefone)
      if (atual.visitas.length > 0) break
      await cliente(`Isso mesmo, pode marcar ${descreverVaga(primeira)}. É a geladeira que não gela.`)
    }
    const marcada = atual.visitas[0]
    passos.push({
      nome: 'Marca a visita no horário escolhido',
      ok: !!marcada && marcada.data === primeira.data && marcada.periodo === primeira.periodo,
      detalhe: marcada ? `${marcada.data} ${marcada.periodo} (pedido: ${primeira.data} ${primeira.periodo})` : 'nenhuma visita criada',
    })
    if (!marcada) throw new Error('A visita não foi marcada.')

    const { count: lembretes } = await sb
      .from('lembretes')
      .select('id', { count: 'exact', head: true })
      .eq('atendimento_id', marcada.id)
      .eq('status', 'pendente')
    passos.push({ nome: 'Programa os lembretes da visita', ok: (lembretes ?? 0) > 0, detalhe: `${lembretes ?? 0} lembrete(s)` })

    // 3. Véspera: adianta o lembrete para agora e roda o envio de verdade, trocando só a Meta por um gravador.
    const enviados: Array<{ para: string; modelo: string; parametros: string[] }> = []
    await sb
      .from('lembretes')
      .update({ enviar_em: new Date(Date.now() - 60_000).toISOString() })
      .eq('atendimento_id', marcada.id)
      .eq('motivo', 'vespera')
      .eq('status', 'pendente')
    const envio = await enviarLembretesVencidos(20, {
      empresaId: empresa.id,
      conta: { phone_number_id: 'teste', nome: empresa.nome, telefone: null },
      enviar: async (_pid, para, modelo, parametros) => {
        enviados.push({ para, modelo, parametros })
        return null
      },
    })
    const pedidoConfirmacao = enviados.find((e) => e.para === telefone && e.modelo === MODELOS.confirmarVisita.nome)
    passos.push({
      nome: 'Na véspera, pede a confirmação com os botões Confirmo / Preciso remarcar',
      ok: !!pedidoConfirmacao,
      detalhe: pedidoConfirmacao
        ? `${pedidoConfirmacao.modelo}: ${pedidoConfirmacao.parametros.join(' | ')}`
        : `nada enviado (${JSON.stringify(envio)})`,
    })
    const { count: cobranca } = await sb
      .from('lembretes')
      .select('id', { count: 'exact', head: true })
      .eq('atendimento_id', marcada.id)
      .eq('motivo', 'cobrar_confirmacao')
      .eq('status', 'pendente')
    passos.push({ nome: 'Agenda a cobrança da confirmação para a tarde', ok: (cobranca ?? 0) === 1, detalhe: `${cobranca ?? 0}` })

    // 4. Cliente toca "Confirmo".
    await cliente('Confirmo')
    for (let i = 0; i < 2; i++) {
      atual = await visitasDoTeste(sb, empresa.id, telefone)
      if (atual.visitas.find((x) => x.id === marcada.id)?.status === 'confirmado') break
      await cliente('Sim, confirmo a visita.')
    }
    atual = await visitasDoTeste(sb, empresa.id, telefone)
    const confirmada = atual.visitas.find((x) => x.id === marcada.id)
    passos.push({ nome: 'Confirma quando o cliente toca "Confirmo"', ok: confirmada?.status === 'confirmado', detalhe: confirmada?.status ?? 'visita sumiu' })

    // 5. Remarcar.
    await cliente(`Na verdade preciso remarcar. Pode ser ${descreverVaga(segunda)}?`)
    for (let i = 0; i < 2; i++) {
      atual = await visitasDoTeste(sb, empresa.id, telefone)
      const v = atual.visitas.find((x) => x.id === marcada.id)
      if (v && v.data === segunda.data && v.periodo === segunda.periodo) break
      await cliente(`Sim, confirma ${descreverVaga(segunda)} por favor.`)
    }
    atual = await visitasDoTeste(sb, empresa.id, telefone)
    const remarcada = atual.visitas.find((x) => x.id === marcada.id)
    passos.push({
      nome: 'Remarca para outro horário',
      ok: !!remarcada && remarcada.data === segunda.data && remarcada.periodo === segunda.periodo,
      detalhe: remarcada ? `${remarcada.data} ${remarcada.periodo} (pedido: ${segunda.data} ${segunda.periodo})` : 'visita sumiu',
    })

    // 6. Desmarcar.
    await cliente('Desculpa, consegui resolver aqui. Pode cancelar a visita, por favor.')
    for (let i = 0; i < 2; i++) {
      atual = await visitasDoTeste(sb, empresa.id, telefone)
      if (atual.visitas.find((x) => x.id === marcada.id)?.status === 'cancelado') break
      await cliente('Sim, pode cancelar.')
    }
    atual = await visitasDoTeste(sb, empresa.id, telefone)
    const final = atual.visitas.find((x) => x.id === marcada.id)
    passos.push({ nome: 'Desmarca a pedido do cliente', ok: final?.status === 'cancelado', detalhe: final?.status ?? 'visita sumiu' })
  } catch (e) {
    passos.push({ nome: 'Execução', ok: false, detalhe: e instanceof Error ? e.message : String(e) })
  } finally {
    try {
      await limparEmpresaTeste(sb, empresa.id)
      passos.push({ nome: 'Limpeza (apaga conversa, cliente e visitas de teste)', ok: true, detalhe: 'ok' })
    } catch (e) {
      passos.push({ nome: 'Limpeza (apaga conversa, cliente e visitas de teste)', ok: false, detalhe: e instanceof Error ? e.message : String(e) })
    }
  }

  const resultado: ResultadoTeste = {
    ok: passos.length > 0 && passos.every((p) => p.ok),
    passos,
    conversa: falas,
    duracaoMs: Date.now() - inicio,
  }
  await sb.from('auditoria').insert({
    empresa_id: empresa.id,
    acao: 'teste_agendamento',
    dados: resultado,
  })
  return resultado
}
