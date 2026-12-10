import { timingSafeEqual } from 'node:crypto'
import { supabaseAdmin } from '@/lib/supabase/admin'

/**
 * O agendador do banco (pg_cron) chama a fila a cada 5 minutos com um token que nasce e mora só no
 * banco (laura.plataforma_config). Assim não é preciso copiar segredo para lugar nenhum.
 */
export async function pulsoValido(recebido: string | null): Promise<boolean> {
  if (!recebido || !/^[0-9a-f]{64}$/.test(recebido)) return false
  const { data } = await supabaseAdmin()
    .from('plataforma_config')
    .select('valor')
    .eq('chave', 'pulso_token')
    .maybeSingle<{ valor: string }>()
  if (!data?.valor) return false
  const a = Buffer.from(data.valor)
  const b = Buffer.from(recebido)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function segredoCronValido(cabecalho: string | null): boolean {
  const segredo = process.env.CRON_SECRET
  if (!segredo || !cabecalho) return false
  const a = Buffer.from(`Bearer ${segredo}`)
  const b = Buffer.from(cabecalho)
  return a.length === b.length && timingSafeEqual(a, b)
}
