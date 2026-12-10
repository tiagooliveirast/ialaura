'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { testarAgendamento } from '@/lib/laura/teste-agendamento'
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
