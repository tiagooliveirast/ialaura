import { describe, expect, it } from 'vitest'
import { completude, essenciaisQueFaltam, lerConhecimento } from './conhecimento'

describe('lerConhecimento', () => {
  it('banco vazio vira padrões seguros', () => {
    const c = lerConhecimento(null)
    expect(c.tom).toBe('proximo')
    expect(c.emojis).toBe(false)
  })
  it('descarta lixo e mantém o que é texto', () => {
    const c = lerConhecimento({ garantia: '  6 meses ', horario: 42, perguntar_antes: ['marca', 'hackear'] })
    expect(c.garantia).toBe('6 meses')
    expect(c.horario).toBeUndefined()
    expect(c.perguntar_antes).toEqual(['marca'])
  })
})

describe('completude', () => {
  it('vai de 0 a 100', () => {
    expect(completude(lerConhecimento({}), false, false, false)).toBe(0)
    const cheio = lerConhecimento({
      pagamento: 'Pix', garantia: '90 dias', horario: '8h às 18h', descricao: 'x', precos: 'x', marcas: 'x',
      prazo: 'x', cancelamento: 'x', faq: [1, 2, 3].map((i) => ({ pergunta: `p${i}`, resposta: `r${i}` })),
    })
    expect(completude(cheio, true, true, true)).toBe(100)
  })
})

describe('essenciaisQueFaltam', () => {
  it('lista o que falta para a Laura atender sozinha', () => {
    expect(essenciaisQueFaltam(lerConhecimento({}), false, false, false)).toEqual([
      'serviços que a empresa faz',
      'bairros e cidades atendidos',
      'horário de atendimento',
      'valor da visita (ou como funciona o orçamento)',
    ])
  })
  it('valor da visita (inclusive grátis, 0) conta como informado', () => {
    expect(essenciaisQueFaltam(lerConhecimento({ horario: '8h às 18h' }), true, true, true)).toEqual([])
  })
  it('regra de orçamento vale no lugar do valor da visita', () => {
    const c = lerConhecimento({ horario: '8h às 18h', orcamento: 'Visita grátis, orçamento na hora' })
    expect(essenciaisQueFaltam(c, false, true, true)).toEqual([])
  })
})
