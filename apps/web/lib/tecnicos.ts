import { ROTULO_APARELHO, type Aparelho } from '@ialaura/shared'

export type Tecnico = { id: string; nome: string; parceiro: boolean; aparelhos: string[]; telefone: string | null }

/** Lista vazia = atende tudo. Visita sem aparelho informado serve para qualquer um. */
export function atendeAparelho(t: Pick<Tecnico, 'aparelhos'>, aparelho: string | null | undefined): boolean {
  return !aparelho || t.aparelhos.length === 0 || t.aparelhos.includes(aparelho)
}

export function nomesDosAparelhos(aparelhos: readonly string[]): string {
  return aparelhos.map((a) => ROTULO_APARELHO[a as Aparelho] ?? a).join(', ')
}

/** "João (parceiro)" */
export function rotuloTecnico(t: Pick<Tecnico, 'nome' | 'parceiro'>): string {
  return t.parceiro ? `${t.nome} (parceiro)` : t.nome
}

/** Link do WhatsApp com o aviso pronto. Sem telefone do cliente: o técnico não vê esse dado. */
export function linkAvisarTecnico(
  t: Pick<Tecnico, 'nome' | 'telefone'>,
  v: { quando: string; bairro: string | null; descricao: string | null },
  site: string,
): string | null {
  const numero = t.telefone?.replace(/\D/g, '')
  if (!numero) return null
  const texto = [
    `Oi, ${t.nome.split(' ')[0]}! Tem visita para você: ${v.quando}${v.bairro ? `, em ${v.bairro}` : ''}.`,
    v.descricao ? `Serviço: ${v.descricao.slice(0, 300)}` : '',
    `O endereço está no sistema: ${site}/tecnico`,
  ]
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto.filter(Boolean).join('\n'))}`
}
