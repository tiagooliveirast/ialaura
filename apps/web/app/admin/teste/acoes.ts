'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { testarAgendamento } from '@/lib/laura/teste-agendamento'
import { exigirAdmin } from '../acoes'

export async function rodarTesteAgendamento() {
  await exigirAdmin()
  const r = await testarAgendamento()
  revalidatePath('/admin/teste')
  redirect(`/admin/teste?resultado=${r.ok ? 'ok' : 'falhou'}`)
}
