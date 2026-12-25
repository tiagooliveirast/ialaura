'use server'

import { normalizarTelefone } from '@ialaura/shared'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { avisarPedidoConexao } from '@/lib/laura/avisos-plataforma'
import { comErro, exigirMembro } from '@/lib/sessao'
import { supabaseAdmin } from '@/lib/supabase/admin'

const VOLTA = '/painel/configuracoes'

function texto(form: FormData, campo: string, max = 1000): string {
  return String(form.get(campo) ?? '').trim().slice(0, max)
}


export async function salvarConfiguracoes(form: FormData) {
  const { sb, membro } = await exigirMembro()
  if (membro.papel !== 'dono') redirect(comErro(VOLTA, 'Só o dono da empresa pode mudar as configurações.'))

  const vagas = Number(texto(form, 'vagas', 3))
  if (!Number.isInteger(vagas) || vagas < 1 || vagas > 20) {
    redirect(comErro(VOLTA, 'Vagas por período: escreva um número de 1 a 20.'))
  }
  const linkGoogle = texto(form, 'link_google', 300)
  if (linkGoogle && !/^https:\/\//.test(linkGoogle)) {
    redirect(comErro(VOLTA, 'O link de avaliação do Google precisa começar com https://'))
  }

  const telResumoBruto = texto(form, 'resumo_telefone', 20)
  const telResumo = telResumoBruto ? normalizarTelefone(telResumoBruto) : null
  if (telResumoBruto && !telResumo) redirect(comErro(VOLTA, 'WhatsApp do resumo: escreva com DDD, por exemplo 71 99999-0000.'))

  // Mantém o treinamento da Laura e só troca os dias de atendimento.
  const { data: atual } = await sb.from('empresas').select('conhecimento').eq('id', membro.empresa_id).single()
  const conhecimento = {
    ...((atual?.conhecimento as Record<string, unknown>) ?? {}),
    sabado: form.get('sabado') === 'on',
    domingo: form.get('domingo') === 'on',
    pix_chave: texto(form, 'pix_chave', 120),
    pix_nome: texto(form, 'pix_nome', 120),
  }

  const { error } = await sb
    .from('empresas')
    .update({
      vagas_por_periodo: vagas,
      link_avaliacao_google: linkGoogle || null,
      mostrar_valores_tv: form.get('mostrar_valores_tv') === 'on',
      resumo_diario: form.get('resumo_diario') === 'on',
      orcamento_pela_equipe: form.get('orcamento_pela_equipe') === 'on',
      tecnico_ve_valores: form.get('tecnico_ve_valores') === 'on',
      resumo_telefone: telResumo,
      conhecimento,
    })
    .eq('id', membro.empresa_id)
  if (error) redirect(comErro(VOLTA, `Não foi possível salvar: ${error.message}`))

  revalidatePath(VOLTA)
  redirect(`${VOLTA}?salvo=1`)
}

/**
 * O dono pede para conectar o WhatsApp. A conexão técnica com a Meta é feita pela equipe da plataforma
 * (painel /admin); aqui registramos o pedido com o número e avisamos a equipe no WhatsApp.
 */
export async function pedirConexaoWhatsapp(form: FormData) {
  const { membro, user } = await exigirMembro()
  if (membro.papel !== 'dono') redirect(comErro(VOLTA, 'Só o dono da empresa pode conectar o WhatsApp.'))
  const numero = normalizarTelefone(texto(form, 'telefone', 30))
  if (!numero) redirect(comErro(VOLTA, 'Escreva o número do WhatsApp da empresa com DDD, por exemplo 71 99999-0000.'))

  const sb = supabaseAdmin()
  const { data: ja } = await sb
    .from('auditoria')
    .select('id')
    .eq('empresa_id', membro.empresa_id)
    .eq('acao', 'whatsapp_pedido')
    .gte('criado_em', new Date(Date.now() - 86_400_000).toISOString())
    .order('criado_em', { ascending: false })
    .limit(1)
  const anterior = ja?.[0]
  if (anterior) {
    // Pedido de menos de um dia: só corrige o número, sem mandar outro aviso para a equipe.
    const { error } = await sb.from('auditoria').update({ dados: { telefone: numero } }).eq('id', anterior.id)
    if (error) redirect(comErro(VOLTA, `Não foi possível corrigir o número: ${error.message}. Tente de novo.`))
  } else {
    const { error } = await sb
      .from('auditoria')
      .insert({ empresa_id: membro.empresa_id, autor_id: user.id, acao: 'whatsapp_pedido', dados: { telefone: numero } })
    if (error) redirect(comErro(VOLTA, `Não foi possível registrar o pedido: ${error.message}. Tente de novo.`))
    const { data: empresa } = await sb.from('empresas').select('nome').eq('id', membro.empresa_id).single<{ nome: string }>()
    const empresaNome = empresa?.nome ?? ''
    const empresaId = membro.empresa_id
    after(async () => {
      const r = await avisarPedidoConexao(empresaNome, numero)
      // Fica fora da empresa (empresa_id nulo): o dono não precisa ler erro interno da plataforma.
      await supabaseAdmin().from('auditoria').insert({ empresa_id: null, alvo: empresaId, acao: 'aviso_pedido_conexao', dados: r })
    })
  }
  revalidatePath(VOLTA)
  redirect(`${VOLTA}?salvo=pedido`)
}

/** Desliga a Laura do número da empresa. O número continua da empresa; só a Laura para de responder. */
export async function desconectarWhatsapp() {
  const { membro, user } = await exigirMembro()
  if (membro.papel !== 'dono') redirect(comErro(VOLTA, 'Só o dono da empresa pode desconectar o WhatsApp.'))
  const sb = supabaseAdmin()
  const { error } = await sb.from('whatsapp_contas').delete().eq('empresa_id', membro.empresa_id)
  if (error) redirect(comErro(VOLTA, `Não foi possível desconectar: ${error.message}`))
  await sb.from('auditoria').insert({ empresa_id: membro.empresa_id, autor_id: user.id, acao: 'whatsapp_desconectado' })
  revalidatePath(VOLTA)
  redirect(`${VOLTA}?salvo=desconectado`)
}

export async function pausarWhatsapp(form: FormData) {
  const { membro } = await exigirMembro()
  if (membro.papel !== 'dono') redirect(comErro(VOLTA, 'Só o dono da empresa pode pausar a Laura.'))
  const status = form.get('acao') === 'ativar' ? 'ativa' : 'suspensa'
  await supabaseAdmin().from('whatsapp_contas').update({ status }).eq('empresa_id', membro.empresa_id)
  revalidatePath(VOLTA)
  redirect(VOLTA)
}
