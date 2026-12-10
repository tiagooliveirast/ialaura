'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { normalizarTelefone } from '@ialaura/shared'
import { MODELOS } from '@/lib/laura/modelos'
import { testarAgendamento } from '@/lib/laura/teste-agendamento'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { enviarModelo } from '@/lib/whatsapp'
import { exigirAdmin } from '../acoes'

export async function rodarTesteAgendamento() {
  await exigirAdmin()
  let ok = false
  try {
    ok = (await testarAgendamento()).ok
  } catch (e) {
    console.error('teste do agendamento:', e instanceof Error ? e.message : e)
  }
  revalidatePath('/admin/teste')
  redirect(`/admin/teste?resultado=${ok ? 'ok' : 'falhou'}`)
}

/**
 * Manda um lembrete de verdade (modelo aprovado na Meta) para o telefone informado, pelo número da empresa
 * do admin. Serve para conferir que a Meta aceita o envio (modelo aprovado, forma de pagamento na conta).
 */
export async function enviarModeloDeTeste(form: FormData) {
  const user = await exigirAdmin()
  const para = normalizarTelefone(String(form.get('telefone') ?? ''))
  const volta = '/admin/teste'
  if (!para) redirect(`${volta}?envio=${encodeURIComponent('Telefone inválido. Use DDD + número.')}`)
  const sb = supabaseAdmin()
  const { data: membro } = await sb
    .from('membros')
    .select('empresa_id, nome, empresa:empresas(nome)')
    .eq('user_id', user.id)
    .eq('papel', 'dono')
    .limit(1)
    .maybeSingle<{ empresa_id: string; nome: string; empresa: { nome: string } | null }>()
  const { data: conta } = membro
    ? await sb.from('whatsapp_contas').select('phone_number_id, status').eq('empresa_id', membro.empresa_id).maybeSingle()
    : { data: null }
  if (!membro || !conta || conta.status !== 'ativa') {
    redirect(`${volta}?envio=${encodeURIComponent('Sua empresa não tem WhatsApp ligado e ativo.')}`)
  }
  let msg: string
  try {
    const waId = await enviarModelo(conta.phone_number_id, para, MODELOS.lembreteVespera.nome, [
      (membro.nome || 'Teste').split(/\s+/)[0]!,
      membro.empresa?.nome ?? 'sua empresa',
      'pela manhã',
    ])
    msg = `Enviado (id ${waId ?? 'sem id'}). Confira o WhatsApp do número ${para}.`
  } catch (e) {
    msg = `A Meta recusou: ${e instanceof Error ? e.message : String(e)}`
  }
  redirect(`${volta}?envio=${encodeURIComponent(msg)}`)
}
