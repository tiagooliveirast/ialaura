import { describe, expect, it } from 'vitest'
import { explicacaoDaVisita, jaExplicou } from './explicacao-visita'

describe('explicação da visita', () => {
  it('usa o texto da empresa; sem ele, o valor; grátis ou sem valor, nada', () => {
    expect(explicacaoDaVisita(5000, { explicacao_visita: 'Do meu jeito, por R$ 50.' })).toBe('Do meu jeito, por R$ 50.')
    expect(explicacaoDaVisita(5000, { explicacao_visita: 'Do meu jeito.' })).toMatch(/^Do meu jeito\. O valor da visita é R\$\s50,00\.$/)
    expect(explicacaoDaVisita(5000, { visita_descontada: true })).toContain('abatidos')
    expect(explicacaoDaVisita(5000, {})).not.toContain('abatidos')
    expect(explicacaoDaVisita(5000, { taxa_regiao: 'Lauro: R$ 80' })).toContain('Dependendo da região')
    expect(explicacaoDaVisita(0, {})).toBeNull()
    expect(explicacaoDaVisita(null, {})).toBeNull()
  })
  it('citar só o preço não conta como explicar', () => {
    const e = explicacaoDaVisita(5000, {})!
    expect(jaExplicou([`Oi!\n\n${e}`], e)).toBe(true)
    expect(jaExplicou(['Sim, a taxa é de R$ 50,00.'], e)).toBe(false)
  })
})
