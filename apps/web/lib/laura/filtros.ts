/**
 * Mensagens que chegam no número da empresa mas não são de cliente: avisos automáticos da própria Meta
 * ("Continue setting up your account", verificação, cobrança). A Laura não deve responder nem abrir
 * conversa para elas.
 */
const NUMEROS_DA_META = new Set(['16465894168', '15550000000', '16505551111'])
const NOMES_DA_META = new Set(['whatsapp business', 'whatsapp', 'meta', 'meta business'])

export function eMensagemDaMeta(
  de: string | undefined,
  contatos: Array<{ wa_id?: string; profile?: { name?: string } }> | undefined,
): boolean {
  if (!de) return false
  if (NUMEROS_DA_META.has(de)) return true
  const nome = (contatos?.[0]?.profile?.name ?? '').trim().toLowerCase()
  // Conta oficial da Meta: número fora do Brasil e perfil com nome da própria Meta.
  return !de.startsWith('55') && NOMES_DA_META.has(nome)
}
