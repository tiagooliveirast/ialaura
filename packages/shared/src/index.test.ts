import { describe, expect, it } from 'vitest'
import { mensalidade, normalizarTelefone, reais, slugificar, telefone } from './index'

describe('normalizarTelefone', () => {
  it('aceita os formatos que o cliente digita', () => {
    expect(normalizarTelefone('(71) 99999-0000')).toBe('5571999990000')
    expect(normalizarTelefone('+55 71 99999-0000')).toBe('5571999990000')
    expect(normalizarTelefone('71 3333-4444')).toBe('557133334444')
  })
  it('recusa número sem DDD ou incompleto', () => {
    expect(normalizarTelefone('99999-0000')).toBeNull()
    expect(normalizarTelefone('')).toBeNull()
  })
  it('o esquema devolve mensagem clara', () => {
    const r = telefone.safeParse('123')
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues[0]?.message).toMatch(/DDD/)
  })
})

describe('dinheiro e preços', () => {
  it('mensalidade soma técnicos adicionais em centavos', () => {
    expect(mensalidade(0)).toBe(43700)
    expect(mensalidade(2)).toBe(43700 + 2 * 5500)
    expect(mensalidade(-3)).toBe(43700)
    expect(mensalidade(1, true)).toBe(49300 + 10200)
  })
  it('reais formata no padrão brasileiro', () => {
    expect(reais(43700).replace(/\s/g, ' ')).toBe('R$ 437,00')
  })
})

describe('slugificar', () => {
  it('tira acento, espaço e símbolo', () => {
    expect(slugificar('Sheik Manutenções')).toBe('sheik-manutencoes')
    expect(slugificar('  Assistência  Paládio!! ')).toBe('assistencia-paladio')
  })
})
