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
  { autor: 'laura', texto: 'Qual a marca e o modelo dela?' },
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
})
