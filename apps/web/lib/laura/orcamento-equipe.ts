import { normalizarTelefone } from '@ialaura/shared'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { enviarModelo } from '@/lib/whatsapp'
import { MODELOS } from './modelos'

type Sb = ReturnType<typeof supabaseAdmin>

const ENCERRADAS = '(cancelado,finalizado,nao_compareceu)'
const APROVA = /^aprovo o conserto[.! ]*$/i

/** O cliente tocou no botão "Aprovo o conserto"? Texto livre não aprova: quem decide o caso é a equipe. */
export function aprovouPeloBotao(texto: string | null): boolean {
  return !!texto && APROVA.test(texto.trim())
}

export type RespostaOrcamento = 'aprovado' | 'equipe' | null

/**
 * Trata a mensagem de um cliente que tem orçamento enviado pela equipe.
 * - tocou em "Aprovo o conserto" na mensagem do orçamento atual: aprova na hora;
 * - qualquer outra resposta com orçamento em aberto (inclusive botão de um valor antigo): quem negocia é a equipe;
 * - sem orçamento em aberto: null, a conversa segue normal.
 * Erro do banco sobe, para a fila tentar de novo. Repetir o mesmo toque dá o mesmo resultado.
 */
export async function tratarRespostaDoOrcamento(
  sb: Sb,
  empresaId: string,
  telefone: string,
  texto: string | null,
  mensagemRespondida: string | null,
): Promise<RespostaOrcamento> {
  if (aprovouPeloBotao(texto) && mensagemRespondida) {
    const { data: v, error } = await sb
      .from('atendimentos')
      .select('id, aprovacao, status, orcamento_centavos')
      .eq('empresa_id', empresaId)
      .eq('orcamento_wa_id', mensagemRespondida)
      .maybeSingle<{ id: string; aprovacao: string; status: string; orcamento_centavos: number | null }>()
    if (error) throw new Error(`Não foi possível ler o orçamento: ${error.message}`)
    if (v && ['cancelado', 'nao_compareceu'].includes(v.status)) return 'equipe'
    if (v?.aprovacao === 'aprovado') return 'aprovado'
    if (v?.aprovacao === 'enviado') {
      const { data: mudou, error: e2 } = await sb
        .from('atendimentos')
        .update({ aprovacao: 'aprovado', orcamento_status: 'aprovado', valor_centavos: v.orcamento_centavos })
        .eq('empresa_id', empresaId)
        .eq('id', v.id)
        .eq('orcamento_wa_id', mensagemRespondida)
        .eq('aprovacao', 'enviado')
        .not('status', 'in', ENCERRADAS)
        .select('id')
      if (e2) throw new Error(`Não foi possível gravar a aprovação: ${e2.message}`)
      // Zero linhas: a equipe decidiu ou mudou o valor no mesmo instante.
      return mudou?.length ? 'aprovado' : 'equipe'
    }
  }

  const { data: cliente, error: e3 } = await sb
    .from('clientes')
    .select('id')
    .eq('empresa_id', empresaId)
    .eq('telefone', telefone)
    .maybeSingle<{ id: string }>()
  if (e3) throw new Error(`Não foi possível ler o cliente: ${e3.message}`)
  if (!cliente) return null
  const { data: abertas, error: e4 } = await sb
    .from('atendimentos')
    .select('aprovacao, orcamento_centavos')
    .eq('empresa_id', empresaId)
    .eq('cliente_id', cliente.id)
    .in('aprovacao', ['diagnostico', 'enviado'])
    .not('status', 'in', ENCERRADAS)
  if (e4) throw new Error(`Não foi possível ler os orçamentos: ${e4.message}`)
  // Orçamento sendo refeito: o botão da mensagem antiga também vai para a equipe.
  const espera = (abertas ?? []).some((v) => v.aprovacao === 'enviado' || (v.orcamento_centavos != null && aprovouPeloBotao(texto)))
  return espera ? 'equipe' : null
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
