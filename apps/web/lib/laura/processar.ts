import { telefoneDoWhatsapp } from '@ialaura/shared'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { enviarImagem, enviarTexto } from '@/lib/whatsapp'
import { empresaLiberada } from '@/lib/cobranca'
import { atender } from './atendente'
import { descreverImagem, transcreverAudio } from './audio'
import { eMensagemDaMeta } from './filtros'
import { aprovouPeloBotao, gravarAprovacao, orcamentoEsperandoCliente } from './orcamento-equipe'
import { MAX_RESPOSTAS, pareceRobo } from './robo'

type Evento = {
  id: number
  evento_id: string
  tentativas: number
  payload: {
    phone_number_id: string | null
    contatos?: Array<{ wa_id?: string; profile?: { name?: string } }>
    mensagem: {
      id: string
      from: string
      type: string
      timestamp?: string
      text?: { body?: string }
      button?: { text?: string }
      interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } }
      audio?: { id?: string; mime_type?: string; voice?: boolean }
      image?: { id?: string; mime_type?: string; caption?: string }
    }
  }
}

const SEM_TEXTO =
  'Não consegui abrir o que você mandou. Pode me escrever em poucas palavras, por favor?'

const AUDIO_FALHOU = 'Não consegui ouvir seu áudio direito. Pode me mandar de novo ou escrever em poucas palavras?'

const PASSOU_PARA_EQUIPE = 'Vou passar sua mensagem para a equipe. Alguém da empresa responde assim que puder.'

const ORCAMENTO_APROVADO = 'Obrigado! Seu orçamento foi aprovado e a equipe já foi avisada para seguir com o conserto.'

/** Resposta de texto fixo, sem passar pelo modelo de IA. */
async function responderFixo(
  sb: ReturnType<typeof supabaseAdmin>,
  empresaId: string,
  conversaId: string,
  phoneNumberId: string,
  para: string,
  conteudo: string,
) {
  let waId: string | null
  try {
    waId = await enviarTexto(phoneNumberId, para, conteudo)
  } catch (e) {
    // O estado já mudou (equipe assumiu ou orçamento aprovado): repetir o evento faria a Laura responder fora de hora.
    console.error('laura: resposta fixa falhou', e instanceof Error ? e.message : e)
    await registrarAviso(empresaId, conversaId, `Não consegui mandar esta mensagem ao cliente: ${conteudo}`)
    return
  }
  await sb
    .from('mensagens')
    .insert({ empresa_id: empresaId, conversa_id: conversaId, direcao: 'saida', autor: 'ia', wa_message_id: waId, tipo: 'text', conteudo })
}

/** Linha interna da conversa: aparece para a equipe, não vai para o cliente nem para o modelo de IA. */
async function registrarAviso(empresaId: string, conversaId: string, conteudo: string) {
  const { error } = await supabaseAdmin()
    .from('mensagens')
    .insert({ empresa_id: empresaId, conversa_id: conversaId, direcao: 'saida', autor: 'sistema', tipo: 'aviso', conteudo })
  if (error) console.error('laura: aviso interno não gravado', error.message)
}

/** Por que a Laura deve parar nesta conversa, em palavras da equipe. Null = pode responder. */
async function motivoParaParar(conversaId: string, semLeitura: boolean): Promise<string | null> {
  const sb = supabaseAdmin()
  const { data, error } = await sb
    .from('mensagens')
    .select('autor, conteudo, tipo')
    .eq('conversa_id', conversaId)
    .gt('criado_em', new Date(Date.now() - 24 * 3600 * 1000).toISOString())
    .order('criado_em', { ascending: false })
    .limit(200)
  if (error) {
    console.error('laura: não foi possível conferir a conversa', error.message)
    return null
  }
  // Só vale o que veio depois da última troca de mãos (linha de sistema ou resposta de alguém da equipe).
  const todas = (data ?? []) as Array<{ autor: string; conteudo: string | null; tipo: string }>
  const troca = todas.findIndex((m) => m.autor === 'sistema' || m.autor === 'humano')
  const atuais = troca === -1 ? todas : todas.slice(0, troca)
  if (semLeitura && atuais.find((m) => m.autor === 'ia')?.conteudo === SEM_TEXTO) {
    return 'A Laura parou: o cliente mandou duas mensagens que ela não consegue abrir.'
  }
  if (atuais.filter((m) => m.autor === 'ia').length >= MAX_RESPOSTAS) {
    return `A Laura parou: respondeu ${MAX_RESPOSTAS} vezes em um dia sem resolver.`
  }
  if (pareceRobo([...atuais].reverse())) return 'A Laura parou: parece um atendente automático do outro lado.'
  return null
}

function textoDa(m: Evento['payload']['mensagem']): string | null {
  return (
    m.text?.body ??
    m.button?.text ??
    m.interactive?.button_reply?.title ??
    m.interactive?.list_reply?.title ??
    null
  )
}

/**
 * Processa um lote da fila. Pode ser chamado em paralelo: cada evento é reservado por um só.
 * Para antes do limite de tempo da Vercel (60 s) e devolve à fila o que não deu tempo de tentar,
 * sem gastar tentativa; assim nenhum cliente fica sem resposta por causa de um lote grande.
 */
export async function processarPendentes(
  limite = 5,
  orcamentoMs = 40_000,
): Promise<{ processados: number; erros: number; devolvidos: number }> {
  const inicio = Date.now()
  const sb = supabaseAdmin()
  const { data: eventos, error } = await sb.rpc('reivindicar_eventos', { p_limite: limite })
  if (error) throw new Error(`Não foi possível ler a fila: ${error.message}`)

  let processados = 0
  let erros = 0
  let devolvidos = 0
  for (const ev of (eventos ?? []) as Evento[]) {
    if (Date.now() - inicio > orcamentoMs) {
      await sb
        .from('webhook_eventos')
        .update({ bloqueado_ate: null, tentativas: Math.max(0, ev.tentativas - 1) })
        .eq('id', ev.id)
      devolvidos++
      continue
    }
    try {
      await processarEvento(ev)
      // O erro de uma tentativa anterior fica registrado, para dar para investigar depois.
      await sb.from('webhook_eventos').update({ processado_em: new Date().toISOString() }).eq('id', ev.id)
      processados++
    } catch (e) {
      erros++
      const msg = e instanceof Error ? e.message : String(e)
      console.error('laura: falha ao processar evento', ev.id, msg)
      await sb.from('webhook_eventos').update({ erro: msg.slice(0, 500) }).eq('id', ev.id)
    }
  }
  return { processados, erros, devolvidos }
}

const ESPERA_MS = Number(process.env.LAURA_ESPERA_MS ?? '6000')

async function chegouOutraDepois(ev: Evento, phoneNumberId: string, de: string): Promise<boolean> {
  const sb = supabaseAdmin()
  const recebidaHa = Date.now() - Number(ev.payload.mensagem.timestamp ?? 0) * 1000
  if (recebidaHa < ESPERA_MS) await new Promise((r) => setTimeout(r, ESPERA_MS - Math.max(0, recebidaHa)))
  const { count } = await sb
    .from('webhook_eventos')
    .select('id', { count: 'exact', head: true })
    .eq('provedor', 'whatsapp')
    .gt('id', ev.id)
    .eq('payload->>phone_number_id', phoneNumberId)
    .eq('payload->mensagem->>from', de)
  return (count ?? 0) > 0
}

async function processarEvento(ev: Evento) {
  const sb = supabaseAdmin()
  const { phone_number_id, mensagem, contatos } = ev.payload
  if (!phone_number_id || !mensagem?.from) return
  // Aviso automático da Meta no número da empresa: não é cliente, não abre conversa nem responde.
  if (eMensagemDaMeta(mensagem.from, contatos)) {
    console.info('laura: aviso automático da Meta ignorado', ev.id, mensagem.from)
    await supabaseAdmin().from('webhook_eventos').update({ erro: 'ignorado: aviso automático da Meta' }).eq('id', ev.id)
    return
  }

  const { data: conta } = await sb
    .from('whatsapp_contas')
    .select('empresa_id, status')
    .eq('phone_number_id', phone_number_id)
    .maybeSingle<{ empresa_id: string; status: string }>()
  if (!conta) throw new Error(`Número ${phone_number_id} não está ligado a nenhuma empresa.`)

  await sb.from('webhook_eventos').update({ empresa_id: conta.empresa_id }).eq('id', ev.id)
  if (conta.status !== 'ativa') return
  if (!(await empresaLiberada(conta.empresa_id))) return

  const { data: empresa } = await sb
    .from('empresas')
    .select('id, nome, cidade, uf, fuso, valor_visita_centavos, conhecimento')
    .eq('id', conta.empresa_id)
    .single()
  if (!empresa) throw new Error('Empresa não encontrada.')

  // Conversa e cadastro usam o mesmo formato, para a Laura achar as visitas marcadas pelo painel e pelo site.
  const telefoneCliente = telefoneDoWhatsapp(mensagem.from)
  const agora = new Date().toISOString()
  const { data: conversa, error: erroConversa } = await sb
    .from('conversas')
    .upsert(
      { empresa_id: empresa.id, wa_telefone: telefoneCliente, ultima_msg_em: agora },
      { onConflict: 'empresa_id,wa_telefone' },
    )
    .select('id, estado, wa_telefone')
    .single<{ id: string; estado: string; wa_telefone: string }>()
  if (erroConversa || !conversa) throw new Error(`Não foi possível abrir a conversa: ${erroConversa?.message}`)

  // Conversa encerrada volta para a Laura quando o cliente escreve de novo.
  if (conversa.estado === 'encerrada') {
    await sb.from('conversas').update({ estado: 'ia' }).eq('id', conversa.id)
    await registrarAviso(empresa.id, conversa.id, 'O cliente voltou a escrever e a Laura retomou a conversa.')
    conversa.estado = 'ia'
  }

  let texto = textoDa(mensagem)
  let audioFalhou = false
  if (!texto && mensagem.type === 'audio' && mensagem.audio?.id) {
    // A Meta reentrega eventos: só transcreve se a mensagem ainda não foi gravada.
    const { count } = await sb.from('mensagens').select('id', { count: 'exact', head: true }).eq('wa_message_id', mensagem.id)
    if ((count ?? 0) > 0) return
    try {
      const t = await transcreverAudio(mensagem.audio.id)
      await sb.from('uso_ia').insert({
        empresa_id: empresa.id,
        conversa_id: conversa.id,
        modelo: t.modelo,
        tokens_entrada: t.tokensEntrada,
        tokens_saida: t.tokensSaida,
        custo_micro_usd: t.custoMicroUsd,
      })
      texto = t.texto || null
    } catch (e) {
      console.error('laura: falha ao transcrever áudio', e instanceof Error ? e.message : e)
    }
    audioFalhou = !texto
  }
  if (!texto && mensagem.type === 'image' && mensagem.image?.id) {
    const { count } = await sb.from('mensagens').select('id', { count: 'exact', head: true }).eq('wa_message_id', mensagem.id)
    if ((count ?? 0) > 0) return
    try {
      const d = await descreverImagem(mensagem.image.id)
      await sb.from('uso_ia').insert({
        empresa_id: empresa.id,
        conversa_id: conversa.id,
        modelo: d.modelo,
        tokens_entrada: d.tokensEntrada,
        tokens_saida: d.tokensSaida,
        custo_micro_usd: d.custoMicroUsd,
      })
      const legenda = mensagem.image.caption?.trim()
      texto = `${legenda ? `${legenda}\n` : ''}[O que aparece na foto: ${d.texto}]`
    } catch (e) {
      console.error('laura: falha ao ler foto', e instanceof Error ? e.message : e)
      texto = mensagem.image.caption?.trim() || null
    }
  }
  const { data: gravada } = await sb
    .from('mensagens')
    .upsert(
      {
        empresa_id: empresa.id,
        conversa_id: conversa.id,
        direcao: 'entrada',
        autor: 'cliente',
        wa_message_id: mensagem.id,
        tipo: mensagem.type,
        conteudo: texto,
        payload: { ...mensagem, nome_perfil: contatos?.[0]?.profile?.name ?? null },
      },
      { onConflict: 'wa_message_id', ignoreDuplicates: true },
    )
    .select('id')
  // Já existia: é reentrega da Meta ou uma nova tentativa depois de erro. Só responde se ninguém
  // respondeu depois desta mensagem (senão o cliente ficaria sem resposta quando a 1ª tentativa falha).
  if (!gravada || gravada.length === 0) {
    const { data: original } = await sb
      .from('mensagens')
      .select('criado_em')
      .eq('wa_message_id', mensagem.id)
      .maybeSingle<{ criado_em: string }>()
    if (!original) return
    const { count } = await sb
      .from('mensagens')
      .select('id', { count: 'exact', head: true })
      .eq('conversa_id', conversa.id)
      .neq('autor', 'sistema')
      .gt('criado_em', original.criado_em)
    if ((count ?? 0) > 0) return
  }

  // Orçamento enviado pela equipe e sem resposta: o botão aprova na hora; qualquer outra coisa quem negocia é a equipe.
  const pendente = await orcamentoEsperandoCliente(sb, empresa.id, telefoneCliente)
  if (pendente) {
    const aprovou = aprovouPeloBotao(texto)
    if (aprovou) {
      await gravarAprovacao(sb, empresa.id, pendente)
      await registrarAviso(empresa.id, conversa.id, 'O cliente aprovou o orçamento. O serviço foi liberado para o técnico.')
    } else if (conversa.estado === 'ia') {
      await sb.from('conversas').update({ estado: 'humano' }).eq('id', conversa.id)
      await registrarAviso(empresa.id, conversa.id, 'Cliente com orçamento em aberto respondeu. A negociação é com a equipe.')
    } else return
    await responderFixo(sb, empresa.id, conversa.id, phone_number_id, mensagem.from, aprovou ? ORCAMENTO_APROVADO : PASSOU_PARA_EQUIPE)
    return
  }

  if (conversa.estado !== 'ia') return

  // Cliente costuma mandar várias mensagens curtas seguidas ("Oi", "Bom dia", e depois o problema).
  // Espera um pouco; se chegou outra mensagem dele depois desta, quem responde é a última, com tudo junto.
  if (await chegouOutraDepois(ev, phone_number_id, mensagem.from)) return

  // Do outro lado pode haver outro robô, ou a Laura não está conseguindo ler: avisa uma vez e chama a equipe.
  const motivo = await motivoParaParar(conversa.id, !texto && !audioFalhou)
  if (motivo) {
    const { error: erroEstado } = await sb.from('conversas').update({ estado: 'humano' }).eq('id', conversa.id)
    if (erroEstado) throw new Error(`Não foi possível passar a conversa para a equipe: ${erroEstado.message}`)
    await registrarAviso(empresa.id, conversa.id, motivo)
    await responderFixo(sb, empresa.id, conversa.id, phone_number_id, mensagem.from, PASSOU_PARA_EQUIPE)
    return
  }

  let resposta: string | null
  let imagens: Array<{ link: string; legenda: string }> = []
  if (!texto) {
    resposta = audioFalhou ? AUDIO_FALHOU : SEM_TEXTO
  } else {
    const r = await atender(sb, empresa, conversa)
    resposta = r.resposta
    imagens = r.imagens
  }
  for (const img of imagens) {
    try {
      const idImg = await enviarImagem(phone_number_id, mensagem.from, img.link, img.legenda)
      await sb.from('mensagens').insert({
        empresa_id: empresa.id,
        conversa_id: conversa.id,
        direcao: 'saida',
        autor: 'ia',
        wa_message_id: idImg,
        tipo: 'image',
        conteudo: img.legenda,
      })
    } catch (e) {
      console.error('laura: falha ao enviar foto', e instanceof Error ? e.message : e)
    }
  }
  if (!resposta) return

  const waId = await enviarTexto(phone_number_id, mensagem.from, resposta)
  await sb.from('mensagens').insert({
    empresa_id: empresa.id,
    conversa_id: conversa.id,
    direcao: 'saida',
    autor: 'ia',
    wa_message_id: waId,
    tipo: 'text',
    conteudo: resposta,
  })
  await sb.from('conversas').update({ ultima_msg_em: new Date().toISOString() }).eq('id', conversa.id)
}
