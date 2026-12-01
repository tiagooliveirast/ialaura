import { createHmac } from 'node:crypto'
/**
 * Envio pela WhatsApp Cloud API.
 * Por enquanto o token vem de WHATSAPP_ACCESS_TOKEN (um token para todas as contas).
 * Quando houver várias empresas com números próprios, o token de cada uma vai para o Vault
 * (laura.whatsapp_contas.token_secret_id).
 */
const VERSAO = process.env.WHATSAPP_GRAPH_VERSION ?? 'v25.0'

export class ErroWhatsapp extends Error {}

export async function enviarTexto(phoneNumberId: string, para: string, texto: string): Promise<string | null> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  if (!token) throw new ErroWhatsapp('Falta WHATSAPP_ACCESS_TOKEN no ambiente.')

  const resp = await fetch(`https://graph.facebook.com/${VERSAO}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: para,
      type: 'text',
      text: { preview_url: false, body: texto },
    }),
  })

  const dados = (await resp.json().catch(() => ({}))) as {
    messages?: Array<{ id: string }>
    error?: { message?: string; code?: number }
  }
  if (!resp.ok) {
    throw new ErroWhatsapp(`WhatsApp recusou o envio (${resp.status}): ${dados.error?.message ?? 'sem detalhe'}`)
  }
  return dados.messages?.[0]?.id ?? null
}

/** Imagem por link público (só dentro da janela de 24h, depois que o cliente escreveu). */
export async function enviarImagem(phoneNumberId: string, para: string, link: string, legenda: string): Promise<string | null> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  if (!token) throw new ErroWhatsapp('Falta WHATSAPP_ACCESS_TOKEN no ambiente.')
  const resp = await fetch(`https://graph.facebook.com/${VERSAO}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: para,
      type: 'image',
      image: { link, caption: legenda },
    }),
  })
  const dados = (await resp.json().catch(() => ({}))) as { messages?: Array<{ id: string }>; error?: { message?: string } }
  if (!resp.ok) throw new ErroWhatsapp(`WhatsApp recusou a imagem (${resp.status}): ${dados.error?.message ?? 'sem detalhe'}`)
  return dados.messages?.[0]?.id ?? null
}

/**
 * Mensagem de modelo (template) aprovado na Meta. É o único jeito de a empresa puxar conversa
 * quando o cliente não escreveu nas últimas 24 horas (lembretes, pesquisa, aviso de técnico a caminho).
 */
export async function enviarModelo(
  phoneNumberId: string,
  para: string,
  nome: string,
  parametros: string[],
  idioma = 'pt_BR',
): Promise<string | null> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  if (!token) throw new ErroWhatsapp('Falta WHATSAPP_ACCESS_TOKEN no ambiente.')

  const resp = await fetch(`https://graph.facebook.com/${VERSAO}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: para,
      type: 'template',
      template: {
        name: nome,
        language: { code: idioma },
        components: parametros.length
          ? [{ type: 'body', parameters: parametros.map((text) => ({ type: 'text', text })) }]
          : [],
      },
    }),
  })

  const dados = (await resp.json().catch(() => ({}))) as {
    messages?: Array<{ id: string }>
    error?: { message?: string }
  }
  if (!resp.ok) {
    throw new ErroWhatsapp(`WhatsApp recusou o modelo "${nome}" (${resp.status}): ${dados.error?.message ?? 'sem detalhe'}`)
  }
  return dados.messages?.[0]?.id ?? null
}

/** PIN de duas etapas do número: derivado da chave do app, então não precisa ser guardado em lugar nenhum. */
function pinDoNumero(phoneNumberId: string): string {
  const segredo = process.env.WHATSAPP_APP_SECRET ?? process.env.CRON_SECRET ?? 'ialaura'
  const h = createHmac('sha256', segredo).update(`pin:${phoneNumberId}`).digest()
  return String(h.readUInt32BE(0) % 1_000_000).padStart(6, '0')
}

async function graph(caminho: string, metodo: 'GET' | 'POST', corpo?: unknown) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  if (!token) throw new ErroWhatsapp('Falta WHATSAPP_ACCESS_TOKEN no ambiente.')
  const resp = await fetch(`https://graph.facebook.com/${VERSAO}/${caminho}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  const dados = (await resp.json().catch(() => ({}))) as Record<string, unknown> & {
    error?: { message?: string; error_user_msg?: string; code?: number }
  }
  if (!resp.ok) {
    const motivo = dados.error?.error_user_msg ?? dados.error?.message ?? String(resp.status)
    if (dados.error?.code === 190) throw new ErroWhatsapp('O token da Meta venceu ou é inválido. Troque o WHATSAPP_ACCESS_TOKEN na Vercel.')
    throw new ErroWhatsapp(motivo)
  }
  return dados
}

/**
 * Deixa um número pronto para a Laura: liga a conta do WhatsApp ao app (para os webhooks chegarem)
 * e registra o número na API de nuvem, se ainda não estiver. Rodar duas vezes não estraga nada.
 */
export async function prepararNumero(phoneNumberId: string, wabaId: string): Promise<{ registrado: boolean }> {
  try {
    await graph(`${wabaId}/subscribed_apps`, 'POST')
  } catch (e) {
    // Diz de quem é o token em uso, para saber se é o usuário do sistema certo.
    const quem = (await graph('me?fields=id,name', 'GET').catch(() => null)) as { id?: string; name?: string } | null
    const sufixo = quem ? ` (token em uso: ${quem.name ?? '?'} ${quem.id ?? ''})` : ''
    throw new ErroWhatsapp(`${e instanceof Error ? e.message : String(e)}${sufixo}`)
  }
  const info = (await graph(`${phoneNumberId}?fields=status,platform_type,code_verification_status`, 'GET')) as {
    status?: string
    platform_type?: string
    code_verification_status?: string
  }
  if (info.platform_type === 'CLOUD_API' && info.status === 'CONNECTED') return { registrado: false }
  if (info.code_verification_status && info.code_verification_status !== 'VERIFIED') {
    throw new ErroWhatsapp('A Meta ainda não confirmou o código do número. Verifique o número no Gerenciador do WhatsApp.')
  }
  await graph(`${phoneNumberId}/register`, 'POST', { messaging_product: 'whatsapp', pin: pinDoNumero(phoneNumberId) })
  return { registrado: true }
}

/** Número no formato que a Meta mostra (ex.: +55 71 9944-8569). Nulo se a Meta não responder. */
export async function numeroDoWhatsapp(phoneNumberId: string): Promise<string | null> {
  try {
    const d = (await graph(`${phoneNumberId}?fields=display_phone_number`, 'GET')) as { display_phone_number?: string }
    return d.display_phone_number ?? null
  } catch {
    return null
  }
}
