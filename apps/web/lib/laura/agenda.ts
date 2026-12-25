import { PERIODOS, ROTULO_PERIODO, type Periodo } from '@ialaura/shared'
import type { supabaseAdmin } from '@/lib/supabase/admin'
import { ehFeriadoNacional } from './feriados'

type SupabaseClient = ReturnType<typeof supabaseAdmin>

export type Vaga = { data: string; periodo: Periodo; livres: number }

export type DiasDeAtendimento = { sabado?: boolean; domingo?: boolean }

/** A empresa atende neste dia? Confere fim de semana e feriado nacional. */
export function atendeNoDia(data: string, dias: DiasDeAtendimento = {}): boolean {
  const semana = new Date(`${data}T12:00:00Z`).getUTCDay()
  if (semana === 6 && dias.sabado === false) return false
  if (semana === 0 && !dias.domingo) return false
  return !ehFeriadoNacional(data)
}

/** O período de hoje ainda não começou? Outros dias sempre servem. Manhã começa às 8h e tarde às 13h. */
export function periodoAindaServe(v: { data: string; periodo: Periodo }, hoje: string, hora: number): boolean {
  return v.data > hoje || (v.data === hoje && hora < (v.periodo === 'manha' ? 8 : 13))
}

export function horaEm(fuso: string, agora = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: fuso }).format(agora))
}

/** Próximos dias de atendimento a partir de hoje (AAAA-MM-DD). */
export function proximosDias(hoje: string, quantos: number, dias: DiasDeAtendimento = {}): string[] {
  const [a, m, d] = hoje.split('-').map(Number)
  const lista: string[] = []
  for (let i = 0; lista.length < quantos && i < quantos * 3; i++) {
    const data = new Date(Date.UTC(a!, m! - 1, d! + i)).toISOString().slice(0, 10)
    if (atendeNoDia(data, dias)) lista.push(data)
  }
  return lista
}

/** Vagas livres por dia e período. Usa o cliente de servidor (service_role). */
export async function vagasDisponiveis(
  sb: SupabaseClient,
  empresaId: string,
  dias: string[],
): Promise<Vaga[]> {
  const combinacoes = dias.flatMap((data) => PERIODOS.map((periodo) => ({ data, periodo })))
  const vagas = await Promise.all(
    combinacoes.map(async ({ data, periodo }) => {
      const { data: livres } = await sb.rpc('vagas_livres', { p_empresa: empresaId, p_data: data, p_periodo: periodo })
      return { data, periodo, livres: typeof livres === 'number' ? livres : 0 }
    }),
  )
  return vagas.filter((v) => v.livres > 0)
}

export function descreverVaga(v: { data: string; periodo: Periodo }): string {
  const [a, m, d] = v.data.split('-').map(Number)
  const dia = new Date(Date.UTC(a!, m! - 1, d!)).toLocaleDateString('pt-BR', {
    timeZone: 'UTC',
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
  })
  return `${dia}, ${ROTULO_PERIODO[v.periodo].toLowerCase()}`
}
