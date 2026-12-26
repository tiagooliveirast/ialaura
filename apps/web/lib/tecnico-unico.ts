import type { supabaseAdmin } from '@/lib/supabase/admin'

/**
 * Empresa com uma pessoa só em campo (parceiro não conta, ele só recebe o que o escritório passa): a visita já nasce com ela, e aparece na agenda dela na hora.
 * Com duas ou mais, fica sem técnico para o escritório escolher.
 */
export async function tecnicoUnico(sb: Pick<ReturnType<typeof supabaseAdmin>, 'from'>, empresaId: string): Promise<string | null> {
  const { data } = await sb.from('membros').select('id').eq('empresa_id', empresaId).eq('ativo', true).eq('atende', true).eq('parceiro', false).limit(2)
  return data?.length === 1 ? (data[0] as { id: string }).id : null
}
