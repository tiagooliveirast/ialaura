import { describe, expect, it } from 'vitest'
import { ehEcoDoContexto } from './audio'
import { lembreteDoMomento } from './conversa-humana'

const c = (texto: string) => ({ autor: 'cliente' as const, texto })
const l = (texto: string) => ({ autor: 'laura' as const, texto })
const marcada = [c('oi'), l('Sua visita está marcada.')]

describe('lembrete do momento', () => {
  it('reclamação: desculpa e equipe; com visita, cancela sem insistir', () => {
    const t = lembreteDoMomento([...marcada, c('Quero cancelar'), l('Poxa, o que aconteceu?'), c('não gostei do atendimento')], true)!
    expect(t).toContain('reclamando')
    expect(t).toContain('desmarcar_visita agora')
    expect(t).toContain('passar_para_humano')
    expect(lembreteDoMomento([...marcada, c('que demora para responder')], false)).not.toContain('desmarcar_visita')
  })
  it('cancelamento: pergunta o motivo uma vez e depois cancela', () => {
    expect(lembreteDoMomento([...marcada, c('quero cancelar a visita')], true)).toContain('uma vez só')
    expect(lembreteDoMomento([...marcada, c('quero cancelar'), l('Tudo bem! O que aconteceu?'), c('vou viajar')], true)).toContain('Não pergunte de novo')
    expect(lembreteDoMomento([...marcada, c('não preciso mais de foto')], false)).toBeNull()
  })
  it('preço e primeiro contato', () => {
    expect(lembreteDoMomento([...marcada, c('achei caro, tem desconto?')], false)).toContain('preço')
    expect(lembreteDoMomento([c('minha geladeira parou')], false)).toContain('primeiro contato')
    expect(lembreteDoMomento([...marcada, c('obrigada')], true)).toBeNull()
  })
  it.each([
    'a máquina faz um barulho horrível', 'está com cheiro péssimo', 'vocês consertam robô aspirador?', 'horário de atendimento normal?',
    'a borracha é grossa', '[O que aparece na foto: geladeira em péssimo estado]', 'cara, minha geladeira parou', 'não gosto de esperar em casa de manhã',
    'vocês podem ver um barulho horrível?',
  ])('não é reclamação nem preço: %s', (f) => expect(lembreteDoMomento([...marcada, c(f)], true)).toBeNull())
  it.each(['nao gostei do atendimento', 'atendimento pessimo', 'o técnico não apareceu', 'fui mal atendida', 'parece um robô', 'que demora'])(
    'é reclamação: %s', (f) => expect(lembreteDoMomento([...marcada, c(f)], false)).toContain('reclamando'))
  it.each(['nao quero mais', 'não precisa vir mais', 'quero desmarcar'])('quer cancelar: %s', (f) =>
    expect(lembreteDoMomento([...marcada, c(f)], true)).toContain('quer cancelar'))
  it('não cancela sem querer', () => {
    expect(lembreteDoMomento([...marcada, c('não quero cancelar, mas a máquina está com cheiro horrível')], true)).toBeNull()
    expect(lembreteDoMomento([...marcada, c('quero cancelar'), l('Tudo bem! O que houve?'), c('pode ser terça então')], true)).toContain('remarcar_visita')
  })
  it('risco e luto seguem a regra própria', () => {
    expect(lembreteDoMomento([c('está vazando gás, cheiro horrível')], false)).toBeNull()
    expect(lembreteDoMomento([...marcada, c('meu pai faleceu, quero cancelar')], true)).toBeNull()
  })
  it('eco do vocabulário não vira fala do cliente', () => {
    expect(ehEcoDoContexto('Geladeira, freezer, máquina de lavar, lava e seca, fogão.')).toBe(true)
    expect(ehEcoDoContexto('Minha geladeira parou, é Consul, moro em Itapuã, pode vir?')).toBe(false)
  })
})
