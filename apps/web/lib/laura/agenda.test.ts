import { describe, expect, it } from 'vitest'
import { descreverVaga, proximosDias } from './agenda'

describe('proximosDias', () => {
  // 2026-12-10 é quinta-feira
  it('pula domingo por padrão e mantém sábado', () => {
    expect(proximosDias('2026-12-10', 4)).toEqual(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-14'])
  })
  it('pula sábado quando a empresa não atende', () => {
    expect(proximosDias('2026-12-10', 3, { sabado: false })).toEqual(['2026-12-10', '2026-12-11', '2026-12-14'])
  })
  it('inclui domingo quando a empresa atende', () => {
    expect(proximosDias('2026-12-12', 2, { domingo: true })).toEqual(['2026-12-12', '2026-12-13'])
  })
  it('atravessa a virada do ano', () => {
    expect(proximosDias('2026-12-31', 2)).toEqual(['2026-12-31', '2027-01-01'])
  })
})

describe('descreverVaga', () => {
  it('fala o dia da semana e o período', () => {
    expect(descreverVaga({ data: '2026-12-14', periodo: 'manha' })).toMatch(/segunda-feira, 14\/12, manhã/)
  })
})
