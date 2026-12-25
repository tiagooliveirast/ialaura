import { describe, expect, it } from 'vitest'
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
})
