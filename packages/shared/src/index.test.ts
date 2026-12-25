import { afterEach, describe, expect, it, vi } from 'vitest'
import { hojeEm, mensalidade, normalizarTelefone, reais, slugificar, telefone, telefoneDoWhatsapp } from './index'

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

describe('hojeEm', () => {
  afterEach(() => vi.useRealTimers())
  it('usa o dia do fuso da empresa, não o do servidor', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-11T02:30:00Z')) // 23h30 do dia 10 na Bahia
    expect(hojeEm('America/Bahia')).toBe('2026-12-10')
    expect(hojeEm('UTC')).toBe('2026-12-11')
  })
})

describe('telefoneDoWhatsapp', () => {
  it('devolve o nono dígito que a Meta tira', () => {
    expect(telefoneDoWhatsapp('557186200412')).toBe('5571986200412')
    expect(telefoneDoWhatsapp('557599991234')).toBe('5575999991234')
  })
  it('não mexe em número completo, fixo ou estrangeiro', () => {
    expect(telefoneDoWhatsapp('5571986200412')).toBe('5571986200412')
    expect(telefoneDoWhatsapp('557133334444')).toBe('557133334444')
    expect(telefoneDoWhatsapp('16465894168')).toBe('16465894168')
  })
  it('o número digitado sem o 9 fica igual ao do WhatsApp', () => {
    expect(normalizarTelefone('71 8620-0412')).toBe('5571986200412')
    expect(normalizarTelefone('(71) 3333-4444')).toBe('557133334444')
  })
})
