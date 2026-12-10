import { processarPendentes } from '@/lib/laura/processar'
import { pulsoValido, segredoCronValido } from '@/lib/pulso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Reprocessa o que ficou na fila (falha de rede, OpenAI fora do ar etc.).
 * Aceita o CRON_SECRET (Vercel) ou o token de pulso do agendador do banco, que chama a cada 5 minutos.
 */
async function processar(req: Request) {
  const autorizado =
    segredoCronValido(req.headers.get('authorization')) || (await pulsoValido(req.headers.get('x-pulso')))
  if (!autorizado) return new Response('Não autorizado', { status: 401 })
  const r = await processarPendentes(20)
  return Response.json(r)
}

export const GET = processar
export const POST = processar
