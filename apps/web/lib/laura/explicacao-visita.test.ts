import { describe, expect, it } from 'vitest'
import { explicacaoDaVisita, jaExplicou } from './explicacao-visita'

describe('explicação da visita', () => {
  it('usa o texto da empresa; sem ele, o valor; grátis ou sem valor, nada', () => {
    expect(explicacaoDaVisita(5000, { explicacao_visita: 'Do meu jeito.' })).toBe('Do meu jeito.')
    expect(explicacaoDaVisita(5000, { visita_descontada: true })).toContain('abatidos')
    expect(explicacaoDaVisita(5000, {})).not.toContain('abatidos')
    expect(explicacaoDaVisita(0, {})).toBeNull()
    expect(explicacaoDaVisita(null, {})).toBeNull()
  })
  it('reconhece o valor dito de outro jeito e não confunde com outro preço', () => {
    const e = explicacaoDaVisita(5000, {})!
    expect(jaExplicou(['Sim, a taxa de deslocamento é de R$ 50,00.'], e, 5000)).toBe(true)
    expect(jaExplicou(['A limpeza custa R$ 500 na visita.'], e, 5000)).toBe(false)
    expect(jaExplicou(['Oi, tudo bem?'], e, 5000)).toBe(false)
  })
})
