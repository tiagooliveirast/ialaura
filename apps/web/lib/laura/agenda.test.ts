import { describe, expect, it } from 'vitest'
import { atendeNoDia, descreverVaga, periodoAindaServe, proximosDias } from './agenda'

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
  it('atravessa a virada do ano sem marcar no feriado', () => {
    expect(proximosDias('2026-12-31', 2)).toEqual(['2026-12-31', '2027-01-02'])
    expect(proximosDias('2026-12-31', 2, { sabado: false })).toEqual(['2026-12-31', '2027-01-04'])
  })
})

describe('descreverVaga', () => {
  it('fala o dia da semana e o período', () => {
    expect(descreverVaga({ data: '2026-12-14', periodo: 'manha' })).toMatch(/segunda-feira, 14\/12, manhã/)
  })
})

describe('atendeNoDia', () => {
  it('não marca em feriado nacional fixo nem na Sexta-feira Santa', () => {
    for (const d of ['2026-12-25', '2027-01-01', '2027-03-26', '2028-04-14', '2026-11-20']) expect(atendeNoDia(d)).toBe(false)
    expect(atendeNoDia('2027-03-25')).toBe(true)
  })
})

describe('periodoAindaServe', () => {
  const hoje = '2026-12-28'
  it('hoje só vale antes de o período começar', () => {
    expect(periodoAindaServe({ data: hoje, periodo: 'manha' }, hoje, 7)).toBe(true)
    expect(periodoAindaServe({ data: hoje, periodo: 'manha' }, hoje, 8)).toBe(false)
    expect(periodoAindaServe({ data: hoje, periodo: 'tarde' }, hoje, 12)).toBe(true)
    expect(periodoAindaServe({ data: hoje, periodo: 'tarde' }, hoje, 13)).toBe(false)
    expect(periodoAindaServe({ data: '2026-12-29', periodo: 'manha' }, hoje, 23)).toBe(true)
  })
})
