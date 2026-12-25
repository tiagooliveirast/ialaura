'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { lerReais } from '@/lib/dinheiro'
import { enviarOrcamentoParaAprovar } from '@/lib/laura/lembretes'
import { comErro, exigirMembro } from '@/lib/sessao'

const VOLTA = '/painel/orcamentos'

function valorDo(form: FormData): number {
  const v = lerReais(form.get('valor'))
  if (v === 'invalido' || v == null || v <= 0) redirect(comErro(VOLTA, 'Escreva o valor total do orçamento, por exemplo 350 ou 1.250,00.'))
  return v
}

/** Manda o orçamento para o cliente aprovar pelo WhatsApp. RLS garante que a visita é da empresa. */
export async function enviarAoCliente(form: FormData) {
  const { sb, membro } = await exigirMembro()
  const id = String(form.get('id') ?? '')
  const servico = String(form.get('servico') ?? '').trim().slice(0, 200)
  const valor = valorDo(form)
  if (servico.length < 3) redirect(comErro(VOLTA, 'Escreva o serviço que o cliente vai aprovar.'))

  const { data, error } = await sb
    .from('atendimentos')
    .update({ orcamento_centavos: valor })
    .eq('id', id)
    .eq('empresa_id', membro.empresa_id)
    .in('aprovacao', ['diagnostico', 'enviado'])
    .select('id')
  if (error || !data?.length) redirect(comErro(VOLTA, `Não foi possível salvar: ${error?.message ?? 'este orçamento já foi decidido. Atualize a página.'}`))

  // Marca como enviado antes de mandar: se o cliente tocar no botão em seguida, a aprovação já é reconhecida.
  await sb.from('atendimentos').update({ aprovacao: 'enviado' }).eq('id', id).eq('empresa_id', membro.empresa_id)
  let falha: string | null = null
  try {
    const foi = await enviarOrcamentoParaAprovar(id, servico)
    if (!foi) falha = 'a empresa não tem WhatsApp ligado'
  } catch (e) {
    falha = e instanceof Error ? e.message : String(e)
  }
  if (falha) {
    await sb.from('atendimentos').update({ aprovacao: 'diagnostico' }).eq('id', id).eq('empresa_id', membro.empresa_id).eq('aprovacao', 'enviado')
    redirect(comErro(VOLTA, `O orçamento não foi enviado: ${falha}. Combine com o cliente por telefone e use "Cliente já aprovou".`))
  }
  revalidatePath(VOLTA)
  redirect(`${VOLTA}?ok=enviado`)
}

/** Decisão combinada com o cliente fora do botão (telefone, conversa). Libera ou encerra para o técnico. */
export async function decidir(form: FormData) {
  const { sb, membro } = await exigirMembro()
  const id = String(form.get('id') ?? '')
  const decisao = form.get('decisao') === 'aprovado' ? 'aprovado' : 'recusado'
  const valor = valorDo(form)

  const { data, error } = await sb
    .from('atendimentos')
    .update({ aprovacao: decisao })
    .eq('id', id)
    .eq('empresa_id', membro.empresa_id)
    .in('aprovacao', ['diagnostico', 'enviado'])
    .select('id')
  if (error || !data?.length) redirect(comErro(VOLTA, `Não foi possível salvar: ${error?.message ?? 'este orçamento já foi decidido. Atualize a página.'}`))
  const { error: e2 } = await sb.rpc('registrar_orcamento', {
    p_atendimento: id,
    p_status: decisao,
    p_valor_centavos: valor,
    p_motivo: String(form.get('motivo') ?? '').trim().slice(0, 300) || null,
  })
  if (e2) redirect(comErro(VOLTA, `O técnico foi avisado, mas o valor não foi salvo: ${e2.message}`))
  revalidatePath(VOLTA)
  redirect(`${VOLTA}?ok=${decisao}`)
}
