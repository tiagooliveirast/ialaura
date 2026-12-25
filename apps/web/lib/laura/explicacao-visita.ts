import { reais } from '@ialaura/shared'
import type { Vaga } from './agenda'
import type { Conhecimento } from './conhecimento'

/**
 * O cliente precisa saber quanto custa e como funciona a visita ANTES de marcar.
 * Quem garante é o código: a explicação entra sozinha na mensagem que oferece os horários,
 * e a visita não é marcada enquanto ela não tiver aparecido na conversa.
 */

type Turno = { autor: 'cliente' | 'laura'; texto: string }

/** Texto da empresa ou, sem ele, um montado com o valor cadastrado. Null = nada a explicar. */
export function explicacaoDaVisita(valorCentavos: number | null, c: Pick<Conhecimento, 'explicacao_visita' | 'visita_descontada'>): string | null {
  if (c.explicacao_visita) return c.explicacao_visita
  if (!valorCentavos) return null
  const valor = reais(valorCentavos)
  return `Funciona assim: o técnico vai até você, identifica o defeito e você recebe o orçamento. A visita custa ${valor}${
    c.visita_descontada ? ', abatidos do valor se você aprovar o conserto. Se não aprovar, fica só essa taxa.' : '.'
  }`
}

const normal = (t: string) => t.normalize('NFKC').replace(/\s+/g, ' ').toLowerCase()

/** A Laura já disse isso nesta conversa? Vale o texto da empresa ou o valor da visita dito com outras palavras. */
export function jaExplicou(textos: readonly string[], explicacao: string, valorCentavos: number | null): boolean {
  const inicio = normal(explicacao).slice(0, 60)
  const inteiro = valorCentavos ? Math.floor(valorCentavos / 100).toLocaleString('pt-BR') : null
  const valor = inteiro ? new RegExp(`r\\$ ?${inteiro.replace('.', '\\.?')}(?![\\d.])`) : null
  return textos.some((t) => {
    const n = normal(t)
    return n.includes(inicio) || (!!valor && valor.test(n) && /taxa|visita|deslocamento/.test(n))
  })
}

/** Cliente que volta de um orçamento ou de um aviso de manutenção: a regra da primeira visita não se aplica. */
export function voltaDeAviso(turnos: readonly Turno[]): boolean {
  return turnos.some((t) => t.autor === 'cliente' && /^(quero agendar|aprovo o conserto)/i.test(t.texto.trim()))
}

export function ofereceHorario(texto: string, vagas: readonly Vaga[]): boolean {
  return vagas.some((v) => {
    const [, m, d] = v.data.split('-')
    return texto.includes(`${d}/${m}`) || texto.includes(v.data)
  })
}

/** Põe a explicação depois do cumprimento curto, se houver, e antes dos horários. */
export function comExplicacao(texto: string, explicacao: string): string {
  const abertura = /^(oi|olá|obrigad[oa]|perfeito|ótimo|certo|entendi|que bom|claro|sim|bom dia|boa tarde|boa noite)(?![\p{L}])[^.!?\n]{0,120}[.!?]/iu.exec(texto)?.[0] ?? ''
  return [abertura, explicacao, texto.slice(abertura.length).trim()].filter(Boolean).join('\n\n')
}
