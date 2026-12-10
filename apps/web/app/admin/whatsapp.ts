'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { normalizarTelefone } from '@ialaura/shared'
import { avisarPedidoConexao, CHAVE_TELEFONE_AVISO, contaDaPlataforma } from '@/lib/laura/avisos-plataforma'
import { cadastrarModelos, LISTA_PLATAFORMA } from '@/lib/laura/modelos'
import { comErro } from '@/lib/sessao'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { numeroDoWhatsapp, prepararNumero } from '@/lib/whatsapp'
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

/** WhatsApp que recebe os avisos da plataforma (pedido de conexão de cliente novo). Vazio desliga os avisos. */
export async function salvarTelefoneAvisos(form: FormData) {
  await exigirAdmin()
  const bruto = String(form.get('telefone') ?? '').trim().slice(0, 30)
  const sb = supabaseAdmin()
  if (!bruto) {
    const { error } = await sb.from('plataforma_config').delete().eq('chave', CHAVE_TELEFONE_AVISO)
    if (error) redirect(comErro('/admin', `Não foi possível desligar os avisos: ${error.message}`) + '#avisos')
    revalidatePath('/admin')
    redirect('/admin?salvo=avisos#avisos')
  }
  const numero = normalizarTelefone(bruto)
  if (!numero) redirect(comErro('/admin', 'WhatsApp dos avisos: escreva com DDD, por exemplo 71 99999-0000.') + '#avisos')
  const conta = await contaDaPlataforma()
  const remetente = conta ? await numeroDoWhatsapp(conta.phone_number_id) : null
  if (remetente && normalizarTelefone(remetente) === numero) {
    redirect(comErro('/admin', 'Esse é o número que manda o aviso. Use outro WhatsApp, por exemplo o seu pessoal.') + '#avisos')
  }
  const { error } = await sb
    .from('plataforma_config')
    .upsert({ chave: CHAVE_TELEFONE_AVISO, valor: numero, atualizado_em: new Date().toISOString() }, { onConflict: 'chave' })
  if (error) redirect(comErro('/admin', `Não foi possível salvar o WhatsApp dos avisos: ${error.message}`) + '#avisos')
  revalidatePath('/admin')
  redirect('/admin?salvo=avisos#avisos')
}

/** Cadastra na conta da plataforma (só nela) o modelo do aviso de pedido de conexão. */
export async function cadastrarModeloAviso() {
  await exigirAdmin()
  const conta = await contaDaPlataforma()
  if (!conta) redirect(comErro('/admin', 'A sua empresa precisa ter um WhatsApp ligado para enviar os avisos.') + '#avisos')
  try {
    await cadastrarModelos(conta.waba_id, LISTA_PLATAFORMA)
  } catch (e) {
    redirect(comErro('/admin', e instanceof Error ? e.message : 'Não foi possível cadastrar o modelo de aviso.') + '#avisos')
  }
  revalidatePath('/admin')
  redirect('/admin?salvo=modelo-aviso#avisos')
}

/** Manda um aviso de exemplo para o WhatsApp dos avisos, para conferir que chega. Até 5 por hora. */
export async function testarAviso() {
  const user = await exigirAdmin()
  const sb = supabaseAdmin()
  const { count, error: erroContagem } = await sb
    .from('auditoria')
    .select('id', { count: 'exact', head: true })
    .eq('acao', 'aviso_teste')
    .gte('criado_em', new Date(Date.now() - 3_600_000).toISOString())
  if (erroContagem) redirect(comErro('/admin', `Não foi possível conferir o limite de testes: ${erroContagem.message}. Tente de novo.`) + '#avisos')
  if ((count ?? 0) >= 5) redirect(comErro('/admin', 'Já foram 5 avisos de teste na última hora. Espere um pouco.') + '#avisos')
  // Conta a tentativa antes de enviar: se não der para registrar, não envia.
  const { data: registro, error: erroRegistro } = await sb
    .from('auditoria')
    .insert({ autor_id: user.id, acao: 'aviso_teste' })
    .select('id')
    .single<{ id: number }>()
  if (erroRegistro) redirect(comErro('/admin', `Não foi possível registrar o teste: ${erroRegistro.message}. Tente de novo.`) + '#avisos')
  const r = await avisarPedidoConexao('Empresa de teste', '5571999990000')
  await sb.from('auditoria').update({ dados: r }).eq('id', registro.id)
  if (!r.enviado) {
    redirect(
      comErro('/admin', `O aviso não saiu: ${r.motivo}. Confira se o modelo está aprovado e o número está certo, e tente de novo em alguns minutos.`) +
        '#avisos',
    )
  }
  redirect('/admin?salvo=aviso-teste#avisos')
}
