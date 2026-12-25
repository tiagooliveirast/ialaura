import { expect, it } from 'vitest'
import { lerReais } from './dinheiro'

it('lê valores do jeito que as pessoas escrevem', () => {
  expect(lerReais('350')).toBe(35000)
  expect(lerReais('R$ 1.250,00')).toBe(125000)
  expect(lerReais('1.250')).toBe(125000)
  expect(lerReais('350.50')).toBe(35050)
  expect(lerReais('99,9')).toBe(9990)
  expect(lerReais('')).toBeNull()
  expect(lerReais('-5')).toBe('invalido')
  expect(lerReais('abc')).toBe('invalido')
  expect(lerReais('200000')).toBe('invalido')
})
