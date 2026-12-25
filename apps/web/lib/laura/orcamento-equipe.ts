import { normalizarTelefone } from '@ialaura/shared'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { enviarModelo } from '@/lib/whatsapp'
import { MODELOS } from './modelos'

type Sb = ReturnType<typeof supabaseAdmin>

const APROVA = /^aprovo o conserto[.! ]*$/i

/** O cliente tocou no botão "Aprovo o conserto"? Texto livre não aprova: quem decide o caso é a equipe. */
export function aprovouPeloBotao(texto: string | null): boolean {
  return !!texto && APROVA.test(texto.trim())
}

export type Pendente = { id: string; orcamento_centavos: number | null }

/** Orçamento que a equipe mandou para este cliente e ainda não teve resposta. O mais recente primeiro. */
export async function orcamentoEsperandoCliente(sb: Sb, empresaId: string, telefone: string): Promise<Pendente | null> {
  const { data: cliente } = await sb
    .from('clientes')
    .select('id')
    .eq('empresa_id', empresaId)
    .eq('telefone', telefone)
    .maybeSingle<{ id: string }>()
  if (!cliente) return null
  const { data } = await sb
    .from('atendimentos')
    .select('id, orcamento_centavos')
    .eq('empresa_id', empresaId)
    .eq('cliente_id', cliente.id)
    .eq('aprovacao', 'enviado')
    .not('status', 'in', '(cancelado,finalizado,nao_compareceu)')
    .order('diagnostico_em', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle<Pendente>()
  return data ?? null
}

/** Grava a aprovação do cliente. Rodar duas vezes dá o mesmo resultado. */
export async function gravarAprovacao(sb: Sb, empresaId: string, p: Pendente): Promise<void> {
  const { error } = await sb
    .from('atendimentos')
    .update({ aprovacao: 'aprovado', orcamento_status: 'aprovado', valor_centavos: p.orcamento_centavos })
    .eq('empresa_id', empresaId)
    .eq('id', p.id)
    .eq('aprovacao', 'enviado')
  if (error) throw new Error(`Não foi possível gravar a aprovação: ${error.message}`)
}

/** Avisa o escritório no WhatsApp que há diagnóstico esperando orçamento. Sem telefone cadastrado, só o painel mostra. */
export async function avisarDiagnostico(atendimentoId: string): Promise<void> {
  const sb = supabaseAdmin()
  const { data } = await sb
    .from('atendimentos')
    .select('empresa_id, cliente:clientes(nome), tecnico:membros(nome), empresa:empresas(nome, resumo_telefone)')
    .eq('id', atendimentoId)
    .single()
  const a = data as unknown as {
    empresa_id: string
    cliente: { nome: string } | null
    tecnico: { nome: string } | null
    empresa: { nome: string; resumo_telefone: string | null } | null
  } | null
  const para = a?.empresa?.resumo_telefone ? normalizarTelefone(a.empresa.resumo_telefone) : null
  if (!a || !para) return
  const { data: conta } = await sb
    .from('whatsapp_contas')
    .select('phone_number_id, status')
    .eq('empresa_id', a.empresa_id)
    .maybeSingle<{ phone_number_id: string; status: string }>()
  if (conta?.status !== 'ativa') return
  await enviarModelo(conta.phone_number_id, para, MODELOS.diagnosticoPronto.nome, [
    a.empresa!.nome,
    a.cliente?.nome ?? 'cliente',
    a.tecnico?.nome ?? 'técnico',
  ])
}
