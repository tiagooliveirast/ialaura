import { supabaseAdmin } from '@/lib/supabase/admin'
import { enviarModelo } from '@/lib/whatsapp'
import { MODELOS_PLATAFORMA } from './modelos'

/** Chave em laura.plataforma_config com o WhatsApp que recebe os avisos da plataforma (o do Tiago). */
export const CHAVE_TELEFONE_AVISO = 'aviso_telefone'

/** 5571999990000 → (71) 99999-0000. Só formata número já normalizado (55 + DDD); o resto volta como veio. */
export function telefoneLegivel(numero: string): string {
  const d = numero.replace(/\D/g, '')
  if (!d.startsWith('55') || (d.length !== 12 && d.length !== 13)) return numero
  const s = d.slice(2)
  if (s.length === 11) return `(${s.slice(0, 2)}) ${s.slice(2, 7)}-${s.slice(7)}`
  if (s.length === 10) return `(${s.slice(0, 2)}) ${s.slice(2, 6)}-${s.slice(6)}`
  return numero
}

export type ContaPlataforma = { phone_number_id: string; waba_id: string }

/**
 * Conta de WhatsApp de onde saem os avisos da plataforma: o número ligado à empresa de um admin
 * (mesmo com a Laura dele pausada: pausar só tira as respostas automáticas).
 * É também a conta (portfólio) onde a equipe cadastra os números dos clientes novos.
 */
export async function contaDaPlataforma(): Promise<ContaPlataforma | null> {
  const sb = supabaseAdmin()
  const { data: admins } = await sb.from('admins_plataforma').select('user_id')
  const ids = (admins ?? []).map((a: { user_id: string }) => a.user_id)
  if (!ids.length) return null
  const { data: membros } = await sb
    .from('membros')
    .select('empresa_id, criado_em')
    .in('user_id', ids)
    .eq('papel', 'dono')
    .eq('ativo', true)
    .order('criado_em', { ascending: true })
  for (const m of (membros ?? []) as Array<{ empresa_id: string }>) {
    const { data: conta } = await sb
      .from('whatsapp_contas')
      .select('phone_number_id, waba_id')
      .eq('empresa_id', m.empresa_id)
      .maybeSingle<ContaPlataforma>()
    if (conta) return conta
  }
  return null
}

export async function telefoneDosAvisos(): Promise<string | null> {
  const { data } = await supabaseAdmin()
    .from('plataforma_config')
    .select('valor')
    .eq('chave', CHAVE_TELEFONE_AVISO)
    .maybeSingle<{ valor: string }>()
  return data?.valor || null
}

export type ResultadoAviso = { enviado: boolean; motivo?: string }

type Dependencias = {
  telefone?: () => Promise<string | null>
  conta?: () => Promise<ContaPlataforma | null>
  enviar?: typeof enviarModelo
}

/**
 * Avisa a equipe da plataforma no WhatsApp que uma empresa pediu para conectar o número.
 * Nunca lança erro: o pedido do dono já foi registrado e aparece no /admin de qualquer jeito.
 */
export async function avisarPedidoConexao(
  empresaNome: string,
  telefoneDaEmpresa: string,
  dep: Dependencias = {},
): Promise<ResultadoAviso> {
  try {
    const para = await (dep.telefone ?? telefoneDosAvisos)()
    if (!para) return { enviado: false, motivo: 'nenhum WhatsApp cadastrado para receber avisos' }
    const conta = await (dep.conta ?? contaDaPlataforma)()
    if (!conta) return { enviado: false, motivo: 'a empresa do admin não tem WhatsApp ligado para enviar o aviso' }
    const m = MODELOS_PLATAFORMA.avisoPedidoConexao
    await (dep.enviar ?? enviarModelo)(conta.phone_number_id, para, m.nome, [
      empresaNome.replace(/\s+/g, ' ').trim().slice(0, 60) || 'sem nome',
      telefoneLegivel(telefoneDaEmpresa),
    ])
    return { enviado: true }
  } catch (e) {
    return { enviado: false, motivo: (e instanceof Error ? e.message : String(e)).slice(0, 300) }
  }
}
