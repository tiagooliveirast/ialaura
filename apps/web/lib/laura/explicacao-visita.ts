import { reais } from '@ialaura/shared'
import { descreverVaga, type Vaga } from './agenda'
import type { Conhecimento } from './conhecimento'

/**
 * O cliente precisa saber quanto custa e como funciona a visita ANTES de marcar.
 * Quem garante é o código: a explicação entra sozinha na mensagem que oferece os horários,
 * e a visita não é marcada enquanto ela não tiver aparecido na conversa.
 */

type Turno = { autor: 'cliente' | 'laura'; texto: string }

type Regras = Pick<Conhecimento, 'explicacao_visita' | 'visita_descontada' | 'taxa_regiao'>

/** Texto da empresa ou, sem ele, um montado com o valor cadastrado. Null = nada a explicar. */
export function explicacaoDaVisita(valorCentavos: number | null, c: Regras): string | null {
  const valor = valorCentavos ? reais(valorCentavos) : null
  const regiao = valor && c.taxa_regiao ? ' Dependendo da região, esse valor pode mudar.' : ''
  if (c.explicacao_visita) {
    // Texto próprio sem preço: o cliente não pode descobrir o valor só na porta de casa.
    return /R\$|gr[áa]tis|sem custo/i.test(c.explicacao_visita) || !valor ? c.explicacao_visita : `${c.explicacao_visita} O valor da visita é ${valor}.${regiao}`
  }
  if (!valor) return null
  return `Funciona assim: o técnico vai até você, identifica o defeito e você recebe o orçamento. A visita custa ${valor}${
    c.visita_descontada ? ', abatidos do valor se você aprovar o conserto. Se não aprovar, fica só essa taxa.' : '.'
  }${regiao}`
}

const normal = (t: string) => t.normalize('NFKC').replace(/\s+/g, ' ').toLowerCase()

/**
 * A Laura já explicou nesta conversa? Citar só o preço não conta: o cliente precisa ouvir a regra inteira,
 * com o texto que a empresa escreveu.
 */
export function jaExplicou(textos: readonly string[], explicacao: string): boolean {
  const inicio = normal(explicacao).slice(0, 60)
  return textos.some((t) => normal(t).includes(inicio))
}

/** Cliente que responde a um orçamento ou aviso de manutenção nosso: a regra da primeira visita não se aplica. */
export function voltaDeAviso(turnos: readonly Turno[]): boolean {
  return turnos.some(
    (t) => t.autor === 'laura' && /conseguiu pensar no orçamento de|segue o orçamento do conserto|já faz .{1,40} desde o último serviço/i.test(t.texto),
  )
}

const FALA_PERIODO: Record<Vaga['periodo'], string> = { manha: 'de manhã', tarde: 'à tarde' }

/** "segunda-feira, 28/12, de manhã" */
export function vagaPorExtenso(v: Vaga): string {
  return descreverVaga(v).replace(/, [^,]*$/, `, ${FALA_PERIODO[v.periodo]}`)
}

export function ofereceHorario(texto: string, vagas: readonly Vaga[]): boolean {
  return vagas.some((v) => {
    const [, m, d] = v.data.split('-')
    return texto.includes(`${d}/${m}`) || texto.includes(v.data)
  })
}

/** Põe a explicação depois do cumprimento curto, se houver, e antes dos horários. */
export function comExplicacao(texto: string, explicacao: string): string {
  const abertura = /^(oi|olá|obrigad[oa]|perfeito|ótimo|certo|entendi|que bom|claro|sim|bom dia|boa tarde|boa noite|poxa|puxa|nossa|imagino|que chato)(?![\p{L}])[^.!?\n]{0,120}[.!?]/iu.exec(texto)?.[0] ?? ''
  return [abertura, explicacao, texto.slice(abertura.length).trim()].filter(Boolean).join('\n\n')
}
