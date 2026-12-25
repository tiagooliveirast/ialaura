import { describe, expect, it } from 'vitest'
import { pareceRobo, parecenca } from './robo'

const c = (conteudo: string) => ({ autor: 'cliente', conteudo, tipo: 'text' })
const l = (conteudo: string) => ({ autor: 'ia', conteudo, tipo: 'text' })

describe('pareceRobo', () => {
  it('para a conversa com o atendente automático que se repetia', () => {
    expect(
      pareceRobo([
        c('Essa eu não consigo ajudar, mas posso tirar dúvidas sobre serviços do portal.'),
        l('Aqui só consertamos eletrodomésticos.'),
        c('Não consigo ajudar com consertos de eletrodomésticos, mas posso tirar dúvidas sobre serviços do portal.'),
        l('Qual é o aparelho?'),
        c('Não consigo ajudar com conserto de eletrodomésticos, mas posso tirar dúvidas sobre serviços do portal.'),
      ]),
    ).toBe(true)
  })
  it('reconhece frases de atendente automático', () => {
    const aviso = 'Irei encerrar a sua sessão dentro de algumas horas.'
    expect(pareceRobo([c(aviso)])).toBe(false)
    expect(pareceRobo([c(aviso), l('oi'), c(aviso)])).toBe(true)
  })
  it('não trava cliente de verdade', () => {
    expect(pareceRobo([c('oi'), c('oi'), c('oi')])).toBe(false)
    expect(pareceRobo([c('vocês atendem hoje?'), c('vocês atendem hoje?'), c('vocês atendem hoje?')])).toBe(false)
    expect(
      pareceRobo([
        c('Minha geladeira Brastemp parou de gelar desde ontem de noite'),
        c('Moro na Rua das Flores, número 20, no bairro da Pituba'),
        c('Pode ser terça de manhã, meu nome é Maria Souza dos Santos'),
      ]),
    ).toBe(false)
  })
  it('ignora mensagens que não são do cliente', () => {
    const m = 'Pode me contar qual é o aparelho e o que está acontecendo com ele?'
    expect(pareceRobo([l(m), l(m), l(m)])).toBe(false)
  })
})

it('parecenca vai de 0 a 1', () => {
  expect(parecenca('geladeira não gela', 'Geladeira nao gela')).toBe(1)
  expect(parecenca('geladeira', 'fogão')).toBe(0)
  expect(parecenca('', 'x')).toBe(0)
})
