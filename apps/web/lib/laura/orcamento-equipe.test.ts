import { expect, it } from 'vitest'
import { aprovouPeloBotao } from './orcamento-equipe'

it('só o botão aprova o orçamento', () => {
  expect(aprovouPeloBotao('Aprovo o conserto')).toBe(true)
  expect(aprovouPeloBotao(' aprovo o conserto. ')).toBe(true)
  expect(aprovouPeloBotao('Aprovo o conserto se fizer por 300')).toBe(false)
  expect(aprovouPeloBotao('não aprovo o conserto')).toBe(false)
  expect(aprovouPeloBotao('Tenho uma dúvida')).toBe(false)
  expect(aprovouPeloBotao(null)).toBe(false)
})
