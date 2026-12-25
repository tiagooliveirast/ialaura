import type { StatusAtendimento } from '@ialaura/shared'

export type Parada = {
  data: string
  status: StatusAtendimento
  endereco: string | null
  bairro: string | null
  cidade: string | null
}

export const enderecoDe = (v: Pick<Parada, 'endereco' | 'bairro' | 'cidade'>) =>
  [v.endereco, v.bairro, v.cidade].filter(Boolean).join(', ')

/** Rota do dia no Google Maps com as visitas ainda abertas. Sem visita com endereço hoje = null. */
export function rotaDoDia(visitas: Parada[], hoje: string): { link: string; paradas: number } | null {
  const deHoje = visitas
    .filter((v) => v.data === hoje && !['finalizado', 'cancelado'].includes(v.status))
    .map(enderecoDe)
    .filter(Boolean)
  const destino = deHoje.at(-1)
  if (!destino) return null
  const meio = deHoje.slice(0, -1).join('|')
  return {
    link: `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(destino)}${
      meio ? `&waypoints=${encodeURIComponent(meio)}` : ''
    }`,
    paradas: deHoje.length,
  }
}
