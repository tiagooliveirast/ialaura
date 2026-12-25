import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/admin', () => ({ supabaseAdminHelo: () => ({}) }))
import { fimDoMes, somarDinheiro } from './dono'

const l = (type: string, amount: unknown, reference_type: string | null = null, received_status = 'pago') => ({ type, amount, reference_type, received_status })

describe('dinheiro do mês igual ao da Helô', () => {
  it('confere com a tela Dinheiro de dezembro de 2026', () => {
    const os = [600, 300, 350, 480, 550, 550, 190, 550, 740, 3000, 950, 600, 600, 200, 700, 250, 100, 600].map((v) => l('IN', String(v), 'OS'))
    expect(somarDinheiro([...os, l('IN', '16.67', 'MENSALIDADE'), l('OUT', '800.00')], ['2557.80'])).toEqual({
      entrou: 1132667, saiu: 80000, gastoNosServicos: 255780, sobrou: 796887, valorMedio: 62833, aReceber: 0,
    })
  })
  it('pendente não é dinheiro que entrou nem saiu', () => {
    const d = somarDinheiro([l('IN', 100, 'OS', 'pendente'), l('OUT', 50, null, 'pendente')], [])
    expect(d).toMatchObject({ entrou: 0, saiu: 0, sobrou: 0, aReceber: 10000, valorMedio: null })
  })
  it('último dia do mês', () => {
    expect(fimDoMes('2026-12-01')).toBe('2026-12-31')
    expect(fimDoMes('2028-02-01')).toBe('2028-02-29')
  })
})
