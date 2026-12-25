import { beforeEach, describe, expect, it, vi } from 'vitest'

const respostas: Array<{ content: string | null; tool_calls?: unknown[] }> = []
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => ({}) }))
vi.mock('./ia', () => ({
  custoMicroUsd: () => 0,
  perguntar: async () => ({ mensagem: respostas.shift(), modelo: 'x', tokensEntrada: 0, tokensSaida: 0 }),
}))
vi.mock('./licoes', async (o) => ({ ...(await o<object>()), licoesAtivas: async () => [] }))
vi.mock('./agenda', async (o) => ({
  ...(await o<object>()),
  vagasDisponiveis: async () => [{ data: '2026-12-28', periodo: 'manha', livres: 3 }],
}))
import { simular, type Turno } from './atendente'
import { jaPediuDados, pedeDadosDoAparelho, prometeVisita } from './conferir-resposta'

const consulta: unknown = new Proxy(() => consulta, {
  get: (_a, k) => (k === 'then' ? (ok: (v: unknown) => void) => ok({ data: [], error: null }) : consulta),
})
const sb = { from: () => consulta } as never
const empresa = { id: 'e', nome: 'Teste', cidade: 'Salvador', uf: 'BA', fuso: 'America/Bahia', valor_visita_centavos: 5000, conhecimento: { perguntar_antes: ['marca', 'modelo', 'foto'] } } as never
const conversa: Turno[] = [
  { autor: 'cliente', texto: 'minha geladeira parou de gelar' },
  { autor: 'laura', texto: 'Funciona assim: o técnico vai até você, identifica o defeito e você recebe o orçamento. Qual a marca e o modelo dela?' },
  { autor: 'cliente', texto: 'Cônsul' },
]

describe('frases', () => {
  it('reconhece pedido de dados do aparelho', () => {
    expect(pedeDadosDoAparelho('Qual é o modelo ou a capacidade da sua geladeira?')).toBe(true)
    expect(pedeDadosDoAparelho('Se puder, me envie uma foto da etiqueta.')).toBe(true)
    expect(pedeDadosDoAparelho('Sem o modelo não tem problema. Qual horário fica melhor?')).toBe(false)
    expect(pedeDadosDoAparelho('Quer que eu marque a visita?')).toBe(false)
    expect(jaPediuDados(conversa)).toBe(true)
    expect(jaPediuDados([{ autor: 'cliente', texto: 'qual marca vocês atendem?' }])).toBe(false)
  })
  it('reconhece promessa de visita, e não confunde com pergunta', () => {
    expect(prometeVisita('Vou marcar a visita para o dia 28/12, manhã.\n\nVou confirmar agora.')).toBe(true)
    expect(prometeVisita('Pronto! Sua visita está marcada para segunda.')).toBe(true)
    expect(prometeVisita('Vou marcar a visita assim que você me passar o endereço.')).toBe(false)
    expect(prometeVisita('Vamos marcar a visita. Qual horário fica melhor?')).toBe(false)
    expect(prometeVisita('Vou confirmar com a equipe.')).toBe(false)
  })
})

describe('frases da revisão', () => {
  it.each([
    'Agendado! Segunda de manhã.', 'Visita confirmada para segunda.', 'Vou te agendar para segunda.',
    'Vou marcar para segunda. Posso ajudar em algo mais?', 'Marquei outra visita para segunda.', 'Pronto, está marcado para segunda.',
  ])('é promessa: %s', (f) => expect(prometeVisita(f)).toBe(true))
  it.each([
    'Vou confirmar se atendemos o seu bairro.', 'Ainda não marquei a visita.', 'Posso deixar sua visita agendada para segunda?',
    'Com a visita marcada, o técnico avalia o aparelho.', 'Vou marcar para segunda. Qual é o seu endereço?',
    'A visita custa R$ 50 e é abatida se aprovar.', 'Vamos marcar a visita!',
  ])('não é promessa: %s', (f) => expect(prometeVisita(f)).toBe(false))
  it('com visita marcada pode dizer que está marcada, mas não que mudou', () => {
    expect(prometeVisita('Sua visita está marcada para segunda.', true)).toBe(false)
    expect(prometeVisita('Vou remarcar sua visita para terça.', true)).toBe(true)
  })
  it('pedido de dados', () => {
    expect(pedeDadosDoAparelho('Qual dia a gente marca?')).toBe(false)
    expect(pedeDadosDoAparelho('Pode mandar a foto!')).toBe(false)
    expect(pedeDadosDoAparelho('Manda uma foto da etiqueta')).toBe(true)
    expect(pedeDadosDoAparelho('Qual marca?')).toBe(true)
  })
})

describe('trava na conversa', () => {
  beforeEach(() => void (respostas.length = 0))
  const marcar = { content: null, tool_calls: [{ id: '1', type: 'function', function: { name: 'marcar_visita', arguments: JSON.stringify({ nome: 'Maria', endereco: 'Rua A, 10', data: '2026-12-28', periodo: 'manha', descricao: 'Geladeira' }) } }] }

  it('não deixa pedir o modelo de novo', async () => {
    respostas.push({ content: 'Qual é o modelo?' }, { content: 'Tenho segunda de manhã. Serve?' })
    expect((await simular(sb, empresa, conversa)).resposta).toBe('Tenho segunda de manhã. Serve?')
  })
  it('prometeu sem marcar: volta e marca de verdade', async () => {
    respostas.push({ content: 'Vou marcar a visita agora.' }, marcar, { content: 'Visita marcada para segunda de manhã.' })
    const r = await simular(sb, empresa, conversa)
    expect(r.acoes[0]).toContain('Marcaria visita: Maria')
    expect(r.resposta).toBe('Visita marcada para segunda de manhã.')
  })
  it('insistiu em prometer: passa para a equipe, nunca engana o cliente', async () => {
    respostas.push(...[1, 2, 3].map(() => ({ content: 'Sua visita foi marcada!' })))
    const r = await simular(sb, empresa, conversa)
    expect(r.passouParaHumano).toBe(true)
    expect(r.resposta).toContain('equipe')
  })
  it('erro, erro, promessa e marcação: marca e responde', async () => {
    const errado = { content: null, tool_calls: [{ id: '2', type: 'function', function: { name: 'marcar_visita', arguments: '{}' } }] }
    respostas.push(errado, errado, { content: 'Vou marcar a visita agora.' }, marcar, { content: 'Visita marcada para segunda de manhã.' })
    const r = await simular(sb, empresa, conversa)
    expect(r.acoes).toHaveLength(1)
    expect(r.resposta).toBe('Visita marcada para segunda de manhã.')
  })
  const semTaxa: Turno[] = [{ autor: 'cliente', texto: 'geladeira parou, sou Maria, Rua A, 10, segunda de manhã' }]
  it('horário oferecido sai com a explicação da visita, uma vez só', async () => {
    respostas.push({ content: 'Obrigado! Tenho segunda, 28/12, de manhã. Serve?' })
    const r1 = (await simular(sb, empresa, semTaxa)).resposta!
    expect(r1).toMatch(/^Obrigado!\n\nFunciona assim: .*R\$\s50,00.*\n\nTenho segunda/s)
    respostas.push({ content: 'Tenho segunda, 28/12, de manhã.' })
    const r2 = await simular(sb, empresa, [...semTaxa, { autor: 'laura', texto: r1 }, { autor: 'cliente', texto: 'quais horários?' }])
    expect(r2.resposta).toBe('Tenho segunda, 28/12, de manhã.')
  })
  it('não marca antes de explicar; marca depois do "pode"', async () => {
    respostas.push(marcar)
    const r1 = await simular(sb, empresa, semTaxa)
    expect(r1.acoes).toEqual([])
    expect(r1.resposta).toContain('Posso marcar para segunda-feira, 28/12, de manhã?')
    respostas.push(marcar, { content: 'Visita marcada.' })
    const r2 = await simular(sb, empresa, [...semTaxa, { autor: 'laura', texto: r1.resposta! }, { autor: 'cliente', texto: 'pode' }])
    expect(r2.acoes).toHaveLength(1)
  })
  it('quem volta de orçamento ou manutenção não ouve a regra da primeira visita', async () => {
    respostas.push(marcar, { content: 'Visita marcada.' })
    expect((await simular(sb, empresa, [
      { autor: 'laura', texto: 'Olá, Maria! Aqui é da Teste. Segue o orçamento do conserto: compressor. Valor: R$ 650,00.' },
      { autor: 'cliente', texto: 'Sim, pode fazer' },
    ])).acoes).toHaveLength(1)
    respostas.length = 0
    respostas.push(marcar)
    expect((await simular(sb, empresa, [{ autor: 'cliente', texto: 'Quero agendar uma visita, geladeira parou' }])).acoes).toEqual([])
  })
})
