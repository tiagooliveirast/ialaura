import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => { throw new Error('não deveria ir ao banco') } }))

import { corpoAssinatura, DIAS_DE_TESTE, linkReaproveitavel, temDireitoAoTeste, testeAplicado, type Preapproval } from './cobranca'

const base = { empresaId: 'e1', empresaNome: 'Assistência X', email: 'dono@x.com', voltarPara: 'https://x/volta', valorCentavos: 43700 }

describe('corpoAssinatura', () => {
  it('primeira assinatura: 7 dias grátis e cobrança mensal em reais', () => {
    const c = corpoAssinatura({ ...base, comTeste: true, agora: new Date('2026-12-10T12:00:00Z') })
    expect(DIAS_DE_TESTE).toBe(7)
    expect(c.auto_recurring).toEqual({
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: 437,
      currency_id: 'BRL',
      start_date: '2026-12-17T12:00:00.000Z',
      end_date: '2036-12-17T12:00:00.000Z',
    })
    expect(c.external_reference).toBe('e1')
    expect(c.status).toBe('pending')
  })
  it('sem teste: cobra já, sem data de início', () => {
    const c = corpoAssinatura({ ...base, comTeste: false, valorCentavos: 49200 })
    expect(c.auto_recurring).not.toHaveProperty('start_date')
    expect(c.auto_recurring).not.toHaveProperty('end_date')
    expect(c.auto_recurring.transaction_amount).toBe(492)
  })
})

describe('temDireitoAoTeste', () => {
  it('só enquanto nenhuma assinatura foi autorizada', () => {
    expect(temDireitoAoTeste(null)).toBe(true)
    expect(temDireitoAoTeste('2026-12-01T00:00:00Z')).toBe(false)
  })
})

describe('linkReaproveitavel', () => {
  const agora = new Date('2026-12-10T12:00:00Z')
  const p = (x: Partial<Preapproval>, inicio?: string): Preapproval => ({
    id: 'p1',
    status: 'pending',
    init_point: 'https://mp/link',
    auto_recurring: { transaction_amount: 437, ...(inicio ? { start_date: inicio } : {}) },
    ...x,
  })
  it('reaproveita link de teste recente com o mesmo valor', () => {
    expect(linkReaproveitavel(p({}, '2026-12-17T11:00:00Z'), 43700, true, agora)).toBe('https://mp/link')
  })
  it('não reaproveita link de teste velho (os 7 dias ficariam curtos)', () => {
    expect(linkReaproveitavel(p({}, '2026-12-12T12:00:00Z'), 43700, true, agora)).toBeNull()
    expect(linkReaproveitavel(p({}), 43700, true, agora)).toBeNull()
  })
  it('sem teste: só reaproveita link que também é sem teste', () => {
    expect(linkReaproveitavel(p({}), 43700, false, agora)).toBe('https://mp/link')
    expect(linkReaproveitavel(p({}, '2026-12-17T11:00:00Z'), 43700, false, agora)).toBeNull()
  })
  it('não reaproveita com valor diferente, status diferente ou sem link', () => {
    expect(linkReaproveitavel(p({}), 49200, false, agora)).toBeNull()
    expect(linkReaproveitavel(p({ status: 'cancelled' }), 43700, false, agora)).toBeNull()
    expect(linkReaproveitavel(p({ init_point: undefined }), 43700, false, agora)).toBeNull()
    expect(linkReaproveitavel(null, 43700, false, agora)).toBeNull()
  })
})

describe('testeAplicado', () => {
  const agora = new Date('2026-12-10T12:00:00Z')
  const base: Preapproval = { id: 'p1', status: 'pending' }
  it('aceita próxima cobrança daqui a 7 dias', () => {
    expect(testeAplicado({ ...base, next_payment_date: '2026-12-17T12:00:00Z' }, agora)).toBe(true)
  })
  it('usa a data de início se não vier a próxima cobrança', () => {
    expect(testeAplicado({ ...base, auto_recurring: { start_date: '2026-12-17T12:00:00Z' } }, agora)).toBe(true)
  })
  it('recusa cobrança hoje ou sem nenhuma data', () => {
    expect(testeAplicado({ ...base, next_payment_date: '2026-12-10T12:00:00Z' }, agora)).toBe(false)
    expect(testeAplicado(base, agora)).toBe(false)
  })
})
