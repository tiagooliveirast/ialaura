'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { cadastrarModelos } from '@/lib/laura/modelos'
import { comErro } from '@/lib/sessao'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { prepararNumero } from '@/lib/whatsapp'
import { exigirAdmin } from './acoes'

function so(form: FormData, campo: string): string {
  return String(form.get(campo) ?? '').replace(/\D/g, '').slice(0, 40)
}

/** Equipe da plataforma liga um número (Cloud API) a uma empresa. Os IDs não são segredo; o token fica no ambiente. */
export async function ligarWhatsappAdmin(form: FormData) {
  await exigirAdmin()
  const empresaId = String(form.get('empresa') ?? '')
  const volta = `/admin/empresa/${empresaId}`
  const phoneNumberId = so(form, 'phone_number_id')
  const wabaId = so(form, 'waba_id')
  if (!empresaId || !phoneNumberId || !wabaId) redirect(comErro(volta, 'Preencha o ID do número e o ID da conta (só números).'))

  const sb = supabaseAdmin()
  const { data: outra } = await sb
    .from('whatsapp_contas')
    .select('empresa_id')
    .eq('phone_number_id', phoneNumberId)
    .maybeSingle<{ empresa_id: string }>()
  if (outra && outra.empresa_id !== empresaId) redirect(comErro(volta, 'Esse número já está ligado a outra empresa.'))

  try {
    await prepararNumero(phoneNumberId, wabaId)
  } catch (e) {
    redirect(comErro(volta, `A Meta não aceitou ligar este número: ${e instanceof Error ? e.message : String(e)}`))
  }

  const { error } = await sb
    .from('whatsapp_contas')
    .upsert({ empresa_id: empresaId, phone_number_id: phoneNumberId, waba_id: wabaId, status: 'ativa' }, { onConflict: 'empresa_id' })
  if (error) redirect(comErro(volta, `Não foi possível ligar o WhatsApp: ${error.message}`))

  after(() => cadastrarModelos(wabaId).catch((e) => console.error('modelos:', e instanceof Error ? e.message : e)))
  revalidatePath(volta)
  redirect(`${volta}?salvo=whatsapp`)
}

/** Cadastra de novo na Meta os modelos de mensagem que faltam para a empresa. */
export async function recadastrarModelosAdmin(form: FormData) {
  await exigirAdmin()
  const empresaId = String(form.get('empresa') ?? '')
  const volta = `/admin/empresa/${empresaId}`
  const { data: conta } = await supabaseAdmin()
    .from('whatsapp_contas')
    .select('waba_id')
    .eq('empresa_id', empresaId)
    .maybeSingle<{ waba_id: string }>()
  if (!conta) redirect(comErro(volta, 'Esta empresa ainda não tem número ligado.'))
  try {
    await cadastrarModelos(conta.waba_id)
  } catch (e) {
    redirect(comErro(volta, e instanceof Error ? e.message : 'Não foi possível cadastrar os modelos.'))
  }
  revalidatePath(volta)
  redirect(`${volta}?salvo=modelos`)
}
