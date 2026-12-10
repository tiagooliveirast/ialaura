import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => { throw new Error('não deveria ir ao banco') } }))

import { corpoAssinatura, DIAS_DE_TESTE, linkReaproveitavel, temDireitoAoTeste, type Preapproval } from './cobranca'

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
    })
    expect(c.external_reference).toBe('e1')
    expect(c.status).toBe('pending')
  })
  it('sem teste: cobra já, sem data de início', () => {
    const c = corpoAssinatura({ ...base, comTeste: false, valorCentavos: 49200 })
    expect(c.auto_recurring).not.toHaveProperty('start_date')
    expect(c.auto_recurring.transaction_amount).toBe(492)
  })
})

describe('temDireitoAoTeste', () => {
  it('só na primeira vez ou se a anterior nunca foi paga', () => {
    expect(temDireitoAoTeste(null, null)).toBe(true)
    expect(temDireitoAoTeste('p1', 'pending')).toBe(true)
    expect(temDireitoAoTeste('p1', 'cancelled')).toBe(false)
    expect(temDireitoAoTeste('p1', 'paused')).toBe(false)
    expect(temDireitoAoTeste('p1', null)).toBe(false)
  })
})

describe('linkReaproveitavel', () => {
  const p = (x: Partial<Preapproval>): Preapproval => ({ id: 'p1', status: 'pending', init_point: 'https://mp/link', auto_recurring: { transaction_amount: 437 }, ...x })
  it('reaproveita link pendente com o mesmo valor', () => {
    expect(linkReaproveitavel(p({}), 43700)).toBe('https://mp/link')
  })
  it('não reaproveita com valor diferente, status diferente ou sem link', () => {
    expect(linkReaproveitavel(p({}), 49200)).toBeNull()
    expect(linkReaproveitavel(p({ status: 'cancelled' }), 43700)).toBeNull()
    expect(linkReaproveitavel(p({ init_point: undefined }), 43700)).toBeNull()
    expect(linkReaproveitavel(null, 43700)).toBeNull()
  })
})
