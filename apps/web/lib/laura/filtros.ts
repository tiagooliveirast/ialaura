/**
 * Mensagens que chegam no número da empresa mas não são de cliente: avisos automáticos da própria Meta
 * ("Continue setting up your account", verificação, cobrança). A Laura não deve responder nem abrir
 * conversa para elas.
 */
// Número oficial que manda os avisos de configuração da conta (visto em 01/12/2026).
const NUMEROS_DA_META = new Set(['16465894168'])
const NOMES_DA_META = new Set(['whatsapp business', 'whatsapp', 'meta', 'meta business'])

export function eMensagemDaMeta(
  de: string | undefined,
  contatos: Array<{ wa_id?: string; profile?: { name?: string } }> | undefined,
): boolean {
  if (!de) return false
  if (NUMEROS_DA_META.has(de)) return true
  const contato = contatos?.find((c) => c.wa_id === de) ?? contatos?.[0]
  const nome = (contato?.profile?.name ?? '').trim().toLowerCase()
  // Conta oficial da Meta: número fora do Brasil e perfil com nome da própria Meta.
  return !de.startsWith('55') && NOMES_DA_META.has(nome)
}
