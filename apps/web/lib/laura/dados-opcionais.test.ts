import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => ({}) }))
import { regrasDosDadosQueAjudam } from './atendente'

describe('dados que ajudam (marca, modelo, foto)', () => {
  it('pede uma vez só e nunca trava a marcação', () => {
    const t = regrasDosDadosQueAjudam(['Marca do aparelho'], true).join('\n')
    expect(t).toContain('ainda não contou: marca do aparelho e diga que')
    expect(t).toContain('NÃO são obrigatórios')
    expect(t).toContain('não peça de novo')
  })
  it('sem foto marcada, não fala de foto', () => {
    expect(regrasDosDadosQueAjudam(['Marca do aparelho'], false).join()).not.toContain('foto')
  })
  it('nada marcado, nenhuma regra', () => {
    expect(regrasDosDadosQueAjudam([], false)).toEqual([])
  })
})
