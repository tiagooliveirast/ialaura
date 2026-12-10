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

class ErroMp extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem)
  }
}

async function mp<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const resp = await fetch(`${API}${caminho}`, {
    ...init,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  })
  const dados = (await resp.json().catch(() => ({}))) as T & { message?: string }
  if (!resp.ok) {
    console.error('mercadopago', caminho, resp.status, dados.message)
    throw new ErroMp(
      resp.status,
      `O Mercado Pago não aceitou o pedido agora (${resp.status}). Tente de novo em alguns minutos; se continuar, fale com o suporte da IA Laura.`,
    )
  }
  return dados
}

export type Preapproval = {
  id: string
  status: 'pending' | 'authorized' | 'paused' | 'cancelled'
  init_point?: string
  next_payment_date?: string
  external_reference?: string
  auto_recurring?: { transaction_amount?: number; start_date?: string }
  summarized?: { charged_quantity?: number | null }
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

export function datasDoTeste(agora: Date): { start_date: string; end_date: string } {
  const inicio = new Date(agora.getTime() + DIAS_DE_TESTE * 86_400_000)
  const fim = new Date(inicio)
  fim.setUTCFullYear(fim.getUTCFullYear() + 10)
  return { start_date: inicio.toISOString(), end_date: fim.toISOString() }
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
      // A documentação diz que start_date só vale junto com end_date; o fim fica bem longe (10 anos).
      ...(d.comTeste ? datasDoTeste(d.agora ?? new Date()) : {}),
    },
  }
}

/**
 * Já existe uma assinatura aberta no Mercado Pago? Reaproveita o link em vez de criar outra
 * (dois cliques ou voltar da página de pagamento não podem gerar duas assinaturas).
 */
export function linkReaproveitavel(p: Preapproval | null, valorCentavos: number, comTeste: boolean, agora = new Date()): string | null {
  if (!p || p.status !== 'pending' || !p.init_point) return null
  const valorAtual = Math.round((p.auto_recurring?.transaction_amount ?? -1) * 100)
  if (valorAtual !== valorCentavos) return null
  const inicio = p.auto_recurring?.start_date ? new Date(p.auto_recurring.start_date).getTime() : null
  if (comTeste) {
    // Os 7 dias contam da criação do link: link velho daria teste encurtado (ou cobrança na hora).
    if (inicio == null || inicio - agora.getTime() < (DIAS_DE_TESTE - 1) * 86_400_000) return null
  } else if (inicio != null) {
    return null
  }
  return p.init_point
}

/**
 * A assinatura criada adia mesmo a primeira cobrança? Usa a próxima cobrança se o Mercado Pago informar,
 * senão a data de início gravada. Sem nenhuma das duas, não dá para garantir: trata como não aplicado.
 */
export function testeAplicado(p: Preapproval, agora = new Date()): boolean {
  const ref = p.next_payment_date ?? p.auto_recurring?.start_date
  if (!ref) return false
  return new Date(ref).getTime() >= agora.getTime() + (DIAS_DE_TESTE - 1) * 86_400_000
}

/** Fecha uma assinatura no Mercado Pago e confere que fechou (cancelar é irreversível lá). */
async function fecharNoMp(id: string): Promise<void> {
  try {
    await mp(`/preapproval/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) })
  } catch {
    // A referência do PUT escreve "canceled"; o GET devolve "cancelled". Tenta a outra grafia.
    await mp(`/preapproval/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ status: 'canceled' }) })
  }
  const depois = await mp<Preapproval>(`/preapproval/${encodeURIComponent(id)}`)
  if (depois.status !== 'cancelled' && (depois.status as string) !== 'canceled') {
    throw new Error('Não foi possível fechar o link de pagamento anterior. Tente de novo em alguns minutos.')
  }
}

/**
 * O teste grátis é só na primeira vez: vale enquanto nenhuma assinatura da empresa chegou a ser autorizada
 * (laura.assinaturas.teste_usado_em). A tela usa o mesmo campo, então nunca promete teste que não vai dar.
 */
export function temDireitoAoTeste(testeUsadoEm: string | null): boolean {
  return !testeUsadoEm
}

export async function criarAssinatura(empresaId: string, email: string, voltarPara: string): Promise<string> {
  const sb = supabaseAdmin()
  const [{ data: empresa }, { data: atual }] = await Promise.all([
    sb.from('empresas').select('nome').eq('id', empresaId).single<{ nome: string }>(),
    sb
      .from('assinaturas')
      .select('mp_preapproval_id, teste_usado_em')
      .eq('empresa_id', empresaId)
      .maybeSingle<{ mp_preapproval_id: string | null; teste_usado_em: string | null }>(),
  ])
  if (!atual) throw new Error('Não encontramos a assinatura desta empresa. Fale com o suporte da IA Laura.')
  const adicionais = await contarTecnicosAdicionais(empresaId)
  const valorCentavos = mensalidade(adicionais)
  const comTeste = temDireitoAoTeste(atual.teste_usado_em)

  if (atual.mp_preapproval_id) {
    // 404: assinatura que não existe nesta conta do Mercado Pago (ex.: criada com o token de teste). Segue como nova.
    const anterior = await mp<Preapproval>(`/preapproval/${encodeURIComponent(atual.mp_preapproval_id)}`).catch((e) => {
      if (e instanceof ErroMp && e.status === 404) return null
      throw e
    })
    if (anterior) {
      if (anterior.status === 'authorized') {
        await sincronizar(anterior.id)
        throw new Error('A assinatura já está ativa. Recarregue a página.')
      }
      const link = linkReaproveitavel(anterior, valorCentavos, comTeste)
      if (link) return link
      // Link aberto com outro valor/prazo, ou assinatura pausada: fecha antes de abrir outra, para nunca cobrar duas vezes.
      if (anterior.status === 'pending' || anterior.status === 'paused') await fecharNoMp(anterior.id)
    }
  }

  const p = await mp<Preapproval>('/preapproval', {
    method: 'POST',
    body: JSON.stringify(
      corpoAssinatura({ empresaId, empresaNome: empresa?.nome ?? '', email, voltarPara, valorCentavos, comTeste }),
    ),
  })
  const { data: gravada, error } = await sb
    .from('assinaturas')
    .update({ mp_preapproval_id: p.id, status: 'pendente', tecnicos_adicionais: adicionais, tecnicos_cobrados: adicionais })
    .eq('empresa_id', empresaId)
    .select('empresa_id')
  if (error || !gravada?.length) {
    await fecharNoMp(p.id).catch(() => null)
    throw new Error(`Não foi possível guardar a assinatura${error ? `: ${error.message}` : ''}. Tente de novo.`)
  }
  if (comTeste) {
    // Confere que o Mercado Pago aceitou adiar a primeira cobrança; se não, não deixa o cliente pagar na hora.
    const conferida = await mp<Preapproval>(`/preapproval/${encodeURIComponent(p.id)}`)
    if (!testeAplicado(conferida)) {
      await fecharNoMp(p.id).catch(() => null)
      console.error('mercadopago: teste grátis não aplicado', p.id, conferida.next_payment_date)
      throw new Error('O Mercado Pago não aplicou os 7 dias grátis. Nada foi cobrado. Fale com o suporte da IA Laura.')
    }
  }
  if (!p.init_point) throw new Error('O Mercado Pago não devolveu o link de pagamento. Tente de novo em alguns minutos.')
  return p.init_point
}

/** Lê o status real no Mercado Pago e grava. Usada pelo webhook e pela rotina diária. */
export async function sincronizar(preapprovalId: string): Promise<void> {
  const p = await mp<Preapproval>(`/preapproval/${encodeURIComponent(preapprovalId)}`)
  const sb = supabaseAdmin()
  const status = STATUS[p.status] ?? ((p.status as string) === 'canceled' ? 'cancelada' : 'pendente')
  const dados: Record<string, unknown> = {
    status,
    proxima_cobranca: p.next_payment_date ? p.next_payment_date.slice(0, 10) : null,
    cobrancas_pagas: Math.max(0, Number(p.summarized?.charged_quantity ?? 0) || 0),
    conferido_em: new Date().toISOString(),
  }
  const { data } = await sb.from('assinaturas').update(dados).eq('mp_preapproval_id', p.id).select('empresa_id, teste_usado_em')
  let linha = data?.[0] as { empresa_id: string; teste_usado_em: string | null } | undefined
  if (!linha && p.external_reference) {
    // Assinatura que não é a guardada (ex.: dois cliques ao mesmo tempo). Só adota se estiver valendo.
    if (status !== 'ativa') return
    const { data: guardada } = await sb
      .from('assinaturas')
      .select('mp_preapproval_id')
      .eq('empresa_id', p.external_reference)
      .maybeSingle<{ mp_preapproval_id: string | null }>()
    // A guardada fica para trás: fecha para não cobrar duas vezes.
    if (guardada?.mp_preapproval_id && guardada.mp_preapproval_id !== p.id) {
      await fecharNoMp(guardada.mp_preapproval_id).catch((e) => console.error('mercadopago: não fechou a antiga', e))
    }
    const { data: adotada } = await sb
      .from('assinaturas')
      .update({ ...dados, mp_preapproval_id: p.id })
      .eq('empresa_id', p.external_reference)
      .select('empresa_id, teste_usado_em')
    linha = adotada?.[0] as typeof linha
  }
  // Cartão já foi aceito alguma vez (ativa ou pagamento atrasado): o teste grátis está usado.
  if (linha && (status === 'ativa' || status === 'inadimplente') && !linha.teste_usado_em) {
    await sb.from('assinaturas').update({ teste_usado_em: new Date().toISOString() }).eq('empresa_id', linha.empresa_id)
  }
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
