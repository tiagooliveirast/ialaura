import { describe, expect, it } from 'vitest'
import { LISTA_PLATAFORMA, MODELOS, MODELOS_PLATAFORMA } from './modelos'

describe('modelos da plataforma', () => {
  it('não se misturam com os modelos cadastrados nas contas dos clientes', () => {
    const daLaura = new Set(Object.values(MODELOS).map((m) => m.nome))
    for (const m of LISTA_PLATAFORMA) expect(daLaura.has(m.nome)).toBe(false)
  })
  it('têm um exemplo para cada variável e não terminam com variável (a Meta recusa)', () => {
    for (const m of Object.values(MODELOS_PLATAFORMA)) {
      const vars = m.texto.match(/\{\{\d+\}\}/g) ?? []
      expect(m.exemplo.length).toBe(vars.length)
      expect(m.texto.trim().endsWith('}}')).toBe(false)
    }
  })
})
