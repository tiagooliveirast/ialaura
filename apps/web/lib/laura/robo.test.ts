import { describe, expect, it } from 'vitest'
import { pareceRobo, parecenca } from './robo'

const c = (conteudo: string) => ({ autor: 'cliente', conteudo, tipo: 'text' })
const l = (conteudo = 'Qual é o aparelho?') => ({ autor: 'ia', conteudo, tipo: 'text' })
const robo = 'Não consigo ajudar com consertos de eletrodomésticos, mas posso tirar dúvidas sobre serviços do portal.'

describe('pareceRobo', () => {
  it('para a conversa com o atendente automático que se repetia', () => {
    expect(pareceRobo([c(robo), l(), c(`Entendi. ${robo}`), l(), c(robo.replace('consertos', 'conserto')), l(), c(robo)])).toBe(true)
    expect(pareceRobo([c(robo), l(), c(robo), l(), c(robo)])).toBe(false)
  })
  it('reconhece duas frases seguidas de atendente automático', () => {
    const aviso = 'Irei encerrar a sua sessão dentro de algumas horas.'
    expect(pareceRobo([c(aviso)])).toBe(false)
    expect(pareceRobo([c(aviso), l(), c(aviso)])).toBe(true)
  })
  it('não trava cliente com mensagem de ausência no próprio WhatsApp', () => {
    const ausencia = 'Esta é uma mensagem automática. No momento não posso responder.'
    expect(pareceRobo([c('Minha geladeira parou'), l(), c(ausencia), c('É uma Brastemp'), l(), c(ausencia), c('Pode ser terça')])).toBe(false)
    expect(pareceRobo([c('oi'), l(), c('quero marcar uma visita'), c(ausencia), l(), c('terça serve'), c(ausencia)])).toBe(false)
    expect(pareceRobo([c('recebi uma mensagem automática de vocês'), l(), c('era mensagem automática mesmo?')])).toBe(false)
  })
  it('não trava quem repete a pergunta sem ter resposta', () => {
    const p = 'Vocês conseguem vir hoje consertar a minha geladeira que parou de gelar?'
    expect(pareceRobo([c(p), c(p), c(p), c(p)])).toBe(false)
  })
  it('não trava quem corrige o endereço ou escreve curto', () => {
    expect(
      pareceRobo([
        c('Moro na Rua das Flores número 20 no bairro da Pituba'),
        l(),
        c('Moro na Rua das Flores número 22 no bairro da Pituba'),
        l(),
        c('Moro na Rua das Flores número 22 apartamento 302 no bairro da Pituba'),
      ]),
    ).toBe(false)
    expect(pareceRobo([c('oi'), l(), c('oi'), l(), c('oi'), l(), c('oi')])).toBe(false)
  })
  it('recomeça a contar depois que a conversa muda de mãos', () => {
    const s = { autor: 'sistema', conteudo: 'Conversa devolvida', tipo: 'aviso' }
    expect(pareceRobo([c(robo), l(), c(robo), l(), c(robo), l(), s, c(robo)])).toBe(false)
  })
})

it('parecenca vai de 0 a 1', () => {
  expect(parecenca('geladeira não gela', 'Geladeira nao gela')).toBe(1)
  expect(parecenca('geladeira', 'fogão')).toBe(0)
  expect(parecenca('', 'x')).toBe(0)
})
