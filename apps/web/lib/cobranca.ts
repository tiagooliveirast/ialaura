import { createHmac, timingSafeEqual } from 'node:crypto'
import { mensalidade } from '@ialaura/shared'
import { supabaseAdmin } from '@/lib/supabase/admin'

/**
 * Assinatura da IA Laura pelo Mercado Pago (preapproval).
 * O webhook nunca é a única fonte: a rotina diária consulta o status real de cada assinatura.
 * O bloqueio por falta de pagamento só vale com COBRANCA_ATIVA=1 (até lá ninguém é bloqueado).
 */
const API = 'https://api.mercadopago.com'

export function cobrancaAtiva(): boolean {
  return process.env.COBRANCA_ATIVA === '1'
}

function token(): string {
  const t = process.env.MERCADOPAGO_ACCESS_TOKEN
  if (!t) throw new Error('O pagamento pelo Mercado Pago ainda não foi configurado (falta MERCADOPAGO_ACCESS_TOKEN). Fale com o suporte da IA Laura.')
  return t
}

async function mp<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const resp = await fetch(`${API}${caminho}`, {
    ...init,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  })
  const dados = (await resp.json().catch(() => ({}))) as T & { message?: string }
  if (!resp.ok) throw new Error(`Mercado Pago recusou (${resp.status}): ${dados.message ?? 'sem detalhe'}`)
  return dados
}

export type Preapproval = {
  id: string
  status: 'pending' | 'authorized' | 'paused' | 'cancelled'
  init_point?: string
  next_payment_date?: string
  external_reference?: string
  auto_recurring?: { transaction_amount?: number }
}

const STATUS: Record<Preapproval['status'], 'pendente' | 'ativa' | 'inadimplente' | 'cancelada'> = {
  pending: 'pendente',
  authorized: 'ativa',
  paused: 'inadimplente',
  cancelled: 'cancelada',
}

/** Técnicos adicionais = pessoas que vão a campo, menos a primeira (incluída no plano). */
export async function contarTecnicosAdicionais(empresaId: string): Promise<number> {
  const { count } = await supabaseAdmin()
    .from('membros')
    .select('id', { count: 'exact', head: true })
    .eq('empresa_id', empresaId)
    .eq('ativo', true)
    .eq('atende', true)
  return Math.max(0, (count ?? 0) - 1)
}

/** Dias grátis na primeira assinatura. O cartão é cadastrado no início; a primeira cobrança vem depois. */
export const DIAS_DE_TESTE = 7

export type DadosAssinatura = {
  empresaId: string
  empresaNome: string
  email: string
  voltarPara: string
  valorCentavos: number
  comTeste: boolean
  agora?: Date
}

/** Corpo do preapproval do Mercado Pago (assinatura sem plano, com o cartão na página do Mercado Pago). */
export function corpoAssinatura(d: DadosAssinatura) {
  return {
    reason: `IA Laura - ${d.empresaNome || 'assinatura'}`.slice(0, 120),
    external_reference: d.empresaId,
    payer_email: d.email,
    back_url: d.voltarPara,
    status: 'pending',
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: d.valorCentavos / 100,
      currency_id: 'BRL',
      // Teste grátis: o cartão é cadastrado agora e a primeira cobrança só sai no start_date (campo documentado
      // da assinatura sem plano; o free_trial do Mercado Pago é para assinatura com plano).
      ...(d.comTeste
        ? { start_date: new Date((d.agora ?? new Date()).getTime() + DIAS_DE_TESTE * 86_400_000).toISOString() }
        : {}),
    },
  }
}

/**
 * Já existe uma assinatura aberta no Mercado Pago? Reaproveita o link em vez de criar outra
 * (dois cliques ou voltar da página de pagamento não podem gerar duas assinaturas).
 */
export function linkReaproveitavel(p: Preapproval | null, valorCentavos: number): string | null {
  if (!p || p.status !== 'pending' || !p.init_point) return null
  const valorAtual = Math.round((p.auto_recurring?.transaction_amount ?? -1) * 100)
  return valorAtual === valorCentavos ? p.init_point : null
}

/**
 * O teste grátis é só na primeira vez. Quem abriu o link e não terminou (pendente) ainda tem direito;
 * quem já teve assinatura autorizada, pausada ou cancelada volta pagando. Sem conseguir ler a anterior, não dá.
 */
export function temDireitoAoTeste(idAnterior: string | null, statusAnterior: Preapproval['status'] | null): boolean {
  return !idAnterior || statusAnterior === 'pending'
}

export async function criarAssinatura(empresaId: string, email: string, voltarPara: string): Promise<string> {
  const sb = supabaseAdmin()
  const [{ data: empresa }, { data: atual }] = await Promise.all([
    sb.from('empresas').select('nome').eq('id', empresaId).single<{ nome: string }>(),
    sb.from('assinaturas').select('mp_preapproval_id, status').eq('empresa_id', empresaId).maybeSingle<{ mp_preapproval_id: string | null; status: string }>(),
  ])
  const adicionais = await contarTecnicosAdicionais(empresaId)
  const valorCentavos = mensalidade(adicionais)

  let anterior: Preapproval | null = null
  if (atual?.mp_preapproval_id) {
    anterior = await mp<Preapproval>(`/preapproval/${encodeURIComponent(atual.mp_preapproval_id)}`).catch(() => null)
    if (anterior?.status === 'authorized') {
      await sincronizar(anterior.id)
      throw new Error('A assinatura já está ativa. Recarregue a página.')
    }
    const link = linkReaproveitavel(anterior, valorCentavos)
    if (link) return link
    // Ficou para trás um link aberto com outro valor: fecha para não sobrar assinatura duplicada.
    if (anterior?.status === 'pending') {
      await mp(`/preapproval/${encodeURIComponent(anterior.id)}`, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) }).catch(() => null)
    }
  }

  const p = await mp<Preapproval>('/preapproval', {
    method: 'POST',
    body: JSON.stringify(
      corpoAssinatura({
        empresaId,
        empresaNome: empresa?.nome ?? '',
        email,
        voltarPara,
        valorCentavos,
        comTeste: temDireitoAoTeste(atual?.mp_preapproval_id ?? null, anterior?.status ?? null),
      }),
    ),
  })
  const { error } = await sb
    .from('assinaturas')
    .update({ mp_preapproval_id: p.id, status: 'pendente', tecnicos_adicionais: adicionais, tecnicos_cobrados: adicionais })
    .eq('empresa_id', empresaId)
  if (error) throw new Error(`Não foi possível guardar a assinatura: ${error.message}. Tente de novo.`)
  if (!p.init_point) throw new Error('O Mercado Pago não devolveu o link de pagamento. Tente de novo em alguns minutos.')
  return p.init_point
}

/** Lê o status real no Mercado Pago e grava. Usada pelo webhook e pela rotina diária. */
export async function sincronizar(preapprovalId: string): Promise<void> {
  const p = await mp<Preapproval>(`/preapproval/${encodeURIComponent(preapprovalId)}`)
  const sb = supabaseAdmin()
  await sb
    .from('assinaturas')
    .update({
      status: STATUS[p.status] ?? 'pendente',
      proxima_cobranca: p.next_payment_date ? p.next_payment_date.slice(0, 10) : null,
      conferido_em: new Date().toISOString(),
    })
    .eq('mp_preapproval_id', p.id)
}

/**
 * Ajusta o valor quando muda o número de técnicos.
 * Entrou técnico: a próxima fatura já sobe. Saiu: continua cobrando até a próxima cobrança passar.
 */
export async function ajustarValor(empresaId: string): Promise<void> {
  const sb = supabaseAdmin()
  const { data: a } = await sb
    .from('assinaturas')
    .select('mp_preapproval_id, tecnicos_cobrados, isenta')
    .eq('empresa_id', empresaId)
    .single()
  const atual = await contarTecnicosAdicionais(empresaId)
  const cobrados = Math.max(a?.tecnicos_cobrados ?? 0, atual)
  await sb.from('assinaturas').update({ tecnicos_adicionais: atual, tecnicos_cobrados: cobrados }).eq('empresa_id', empresaId)
  if (a?.mp_preapproval_id && !a.isenta && cobrados !== a.tecnicos_cobrados && process.env.MERCADOPAGO_ACCESS_TOKEN) {
    await mp(`/preapproval/${encodeURIComponent(a.mp_preapproval_id)}`, {
      method: 'PUT',
      body: JSON.stringify({ auto_recurring: { transaction_amount: mensalidade(cobrados) / 100 } }),
    })
  }
}

/** Rotina diária: confere cada assinatura e baixa os técnicos removidos depois da cobrança. */
export async function reconciliarAssinaturas(): Promise<{ conferidas: number; erros: number }> {
  if (!process.env.MERCADOPAGO_ACCESS_TOKEN) return { conferidas: 0, erros: 0 }
  const sb = supabaseAdmin()
  const { data } = await sb
    .from('assinaturas')
    .select('empresa_id, mp_preapproval_id, tecnicos_adicionais, tecnicos_cobrados, proxima_cobranca')
    .not('mp_preapproval_id', 'is', null)
  let conferidas = 0
  let erros = 0
  const hoje = new Date().toISOString().slice(0, 10)
  for (const a of data ?? []) {
    try {
      // Cobrança já passou com técnico a menos: a partir de agora cobra o número atual.
      if (a.tecnicos_cobrados > a.tecnicos_adicionais && a.proxima_cobranca && a.proxima_cobranca <= hoje) {
        await mp(`/preapproval/${encodeURIComponent(a.mp_preapproval_id!)}`, {
          method: 'PUT',
          body: JSON.stringify({ auto_recurring: { transaction_amount: mensalidade(a.tecnicos_adicionais) / 100 } }),
        })
        await sb.from('assinaturas').update({ tecnicos_cobrados: a.tecnicos_adicionais }).eq('empresa_id', a.empresa_id)
      }
      await sincronizar(a.mp_preapproval_id!)
      conferidas++
    } catch {
      erros++
    }
  }
  return { conferidas, erros }
}

/** Confere a assinatura x-signature do webhook do Mercado Pago. */
export function assinaturaMpConfere(req: Request, dataId: string): boolean {
  const segredo = process.env.MERCADOPAGO_WEBHOOK_SECRET
  const cabecalho = req.headers.get('x-signature')
  const requestId = req.headers.get('x-request-id')
  if (!segredo || !cabecalho || !requestId) return false
  const partes = Object.fromEntries(cabecalho.split(',').map((p) => p.trim().split('=') as [string, string]))
  if (!partes.ts || !partes.v1) return false
  const manifesto = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${partes.ts};`
  const esperado = Buffer.from(createHmac('sha256', segredo).update(manifesto).digest('hex'))
  const recebido = Buffer.from(partes.v1)
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido)
}

/** Busca o preapproval a partir de um pagamento autorizado (evento subscription_authorized_payment). */
export async function preapprovalDoPagamento(pagamentoId: string): Promise<string | null> {
  const r = await mp<{ preapproval_id?: string }>(`/authorized_payments/${encodeURIComponent(pagamentoId)}`)
  return r.preapproval_id ?? null
}

/** A empresa pode usar a Laura? Isenta ou ativa; com cobrança desligada, sempre pode. */
export async function empresaLiberada(empresaId: string): Promise<boolean> {
  if (!cobrancaAtiva()) return true
  const { data } = await supabaseAdmin().from('assinaturas').select('status, isenta').eq('empresa_id', empresaId).maybeSingle()
  return !!data && (data.isenta || data.status === 'ativa')
}
