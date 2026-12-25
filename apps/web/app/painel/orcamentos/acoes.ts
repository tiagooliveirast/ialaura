'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { lerReais } from '@/lib/dinheiro'
import { enviarOrcamentoParaAprovar } from '@/lib/laura/lembretes'
import { comErro, exigirMembro } from '@/lib/sessao'

const VOLTA = '/painel/orcamentos'
const VALOR_INVALIDO = 'Valor inválido. Escreva só o número, por exemplo 350 ou 1.250,00.'

/** Manda o orçamento para o cliente aprovar pelo WhatsApp. RLS garante que a visita é da empresa. */
export async function enviarAoCliente(form: FormData) {
  const { sb, membro } = await exigirMembro()
  const id = String(form.get('id') ?? '')
  const servico = String(form.get('servico') ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const valor = lerReais(form.get('valor'))
  if (valor === 'invalido') redirect(comErro(VOLTA, VALOR_INVALIDO))
  if (!valor) redirect(comErro(VOLTA, 'Escreva o valor total do orçamento.'))
  if (servico.length < 3) redirect(comErro(VOLTA, 'Escreva o serviço que o cliente vai aprovar.'))

  const { data: antes } = await sb
    .from('atendimentos')
    .select('aprovacao, orcamento_centavos, orcamento_servico, orcamento_wa_id')
    .eq('id', id)
    .eq('empresa_id', membro.empresa_id)
    .maybeSingle<{ aprovacao: string | null; orcamento_centavos: number | null; orcamento_servico: string | null; orcamento_wa_id: string | null }>()
  // Um update só, e só se ninguém decidiu antes. Sem orcamento_wa_id, o botão da mensagem antiga deixa de aprovar.
  const { data: mudou, error } = await sb
    .from('atendimentos')
    .update({ aprovacao: 'enviado', orcamento_centavos: valor, orcamento_servico: servico, orcamento_wa_id: null })
    .eq('id', id)
    .eq('empresa_id', membro.empresa_id)
    .in('aprovacao', ['diagnostico', 'enviado'])
    .select('id')
  if (error || !antes || !mudou?.length) {
    redirect(comErro(VOLTA, `Não foi possível salvar: ${error?.message ?? 'este orçamento já foi decidido. Atualize a página.'}`))
  }

  let waId: string | null = null
  let falha = 'a empresa não tem WhatsApp ligado'
  try {
    waId = await enviarOrcamentoParaAprovar(id, servico)
  } catch (e) {
    falha = e instanceof Error ? e.message : String(e)
  }
  if (!waId) {
    // Volta como estava: se o cliente já tinha um orçamento, o botão dele continua valendo.
    await sb.from('atendimentos').update(antes).eq('id', id).eq('empresa_id', membro.empresa_id).eq('aprovacao', 'enviado').is('orcamento_wa_id', null)
    redirect(comErro(VOLTA, `O orçamento não foi enviado: ${falha}. Fale com o cliente e use "Já combinei com o cliente".`))
  }
  await sb.from('atendimentos').update({ orcamento_wa_id: waId }).eq('id', id).eq('empresa_id', membro.empresa_id).eq('aprovacao', 'enviado')
  revalidatePath(VOLTA)
  redirect(`${VOLTA}?ok=enviado`)
}

async function decidir(decisao: 'aprovado' | 'recusado' | 'reabrir', form: FormData) {
  const { sb } = await exigirMembro()
  const valor = lerReais(form.get('valor'))
  if (valor === 'invalido') redirect(comErro(VOLTA, VALOR_INVALIDO))
  // O banco confere a empresa e muda tudo de uma vez, ou nada.
  const { error } = await sb.rpc('decidir_orcamento', {
    p_atendimento: String(form.get('id') ?? ''),
    p_decisao: decisao,
    p_valor_centavos: valor,
    p_motivo: String(form.get('motivo') ?? '').trim().slice(0, 300) || null,
  })
  if (error) redirect(comErro(VOLTA, error.message))
  revalidatePath(VOLTA)
  redirect(`${VOLTA}?ok=${decisao}`)
}

export async function clienteAprovou(form: FormData) {
  await decidir('aprovado', form)
}

export async function encerrarSemServico(form: FormData) {
  await decidir('recusado', form)
}

export async function reabrir(form: FormData) {
  await decidir('reabrir', form)
}
