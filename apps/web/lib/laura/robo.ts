/**
 * Trava contra conversa com outro robô (atendente automático de banco, governo, cobrança).
 * Sem ela, dois robôs se respondem sem parar e cada resposta custa crédito de IA.
 */
export type MensagemCurta = { autor: string; conteudo: string | null; tipo?: string | null }

/** Teto de respostas da Laura na mesma conversa em uma hora. Conversa real de agendamento fica bem abaixo. */
export const MAX_RESPOSTAS_POR_HORA = 25

function palavras(t: string): Set<string> {
  return new Set(
    t
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  )
}

/** Parecença entre dois textos, de 0 a 1 (palavras em comum sobre o total). */
export function parecenca(a: string, b: string): number {
  const x = palavras(a)
  const y = palavras(b)
  if (!x.size || !y.size) return 0
  let comuns = 0
  for (const p of x) if (y.has(p)) comuns++
  return comuns / (x.size + y.size - comuns)
}

const FRASES_DE_ROBO = [
  /encerr\w* (a )?(sua |esta |essa )?sess[aã]o/i,
  /(sou|aqui [eé]) (o|a|um|uma) (seu |sua )?(assistente|atendente) virtual/i,
  /mensagem autom[aá]tica/i,
  /n[aã]o responda (a )?est[ae] mensagem/i,
]

/**
 * Do outro lado parece haver um robô?
 * - três mensagens seguidas do "cliente" quase iguais e longas (gente que repete escreve curto); ou
 * - frase típica de atendente automático em duas mensagens diferentes.
 * `mensagens` em ordem, da mais antiga para a mais nova.
 */
export function pareceRobo(mensagens: MensagemCurta[]): boolean {
  const doCliente = mensagens
    .filter((m) => m.autor === 'cliente' && (m.tipo ?? 'text') === 'text' && m.conteudo)
    .map((m) => m.conteudo as string)
  if (doCliente.filter((t) => FRASES_DE_ROBO.some((r) => r.test(t))).length >= 2) return true
  const [a, b, c] = doCliente.slice(-3)
  if (!a || !b || !c) return false
  if ([a, b, c].some((t) => palavras(t).size < 7)) return false
  return parecenca(a, b) >= 0.6 && parecenca(b, c) >= 0.6
}
