/**
 * Trava contra conversa com outro robô (atendente automático de banco, governo, cobrança).
 * Sem ela, dois robôs se respondem sem parar e cada resposta custa crédito de IA.
 */
export type MensagemCurta = { autor: string; conteudo: string | null; tipo?: string | null }

/** Teto de respostas da Laura na mesma conversa em um dia. Um agendamento completo usa menos de 15. */
export const MAX_RESPOSTAS = 40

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
  /^\W*(ol[aá][,!. ]+)?(eu )?(sou|aqui [eé]) (o|a|um|uma) (seu |sua )?(assistente|atendente) virtual/i,
  /^\W*est[ae] [eé] uma mensagem autom[aá]tica/i,
  /n[aã]o responda (a )?est[ae] mensagem/i,
]

/** Quantas mensagens longas quase iguais, cada uma depois de uma resposta da Laura, indicam um robô. */
const REPETICOES = 4

/**
 * Do outro lado parece haver um robô? Só olha as ÚLTIMAS mensagens do cliente, e só conta repetição que veio
 * depois de uma resposta da Laura: gente que repete a pergunta porque ninguém respondeu não é robô.
 * - as duas últimas são frases típicas de atendente automático; ou
 * - as quatro últimas são longas e quase iguais.
 * `mensagens` em ordem, da mais antiga para a mais nova, já a partir da última vez que a conversa mudou de mãos.
 */
export function pareceRobo(mensagens: MensagemCurta[]): boolean {
  // Blocos do cliente entre uma resposta da Laura e outra, do mais novo para o mais antigo.
  const blocos: string[][] = []
  let novo = true
  for (const m of [...mensagens].reverse()) {
    if (m.autor === 'ia') novo = true
    else if (m.autor === 'cliente') {
      if ((m.tipo ?? 'text') !== 'text' || !m.conteudo) break
      if (novo) {
        if (blocos.length === REPETICOES) break
        blocos.push([])
      }
      blocos.at(-1)!.push(m.conteudo)
      novo = false
    } else break
  }
  const automatica = (t: string) => FRASES_DE_ROBO.some((r) => r.test(t))
  // Bloco com uma mensagem de gente no meio é gente, mesmo que o WhatsApp dela também responda sozinho.
  const soAutomatica = (bl: string[] | undefined) => !!bl && bl.every(automatica)
  if (soAutomatica(blocos[0]) && soAutomatica(blocos[1])) return true
  if (blocos.length < REPETICOES || blocos.flat().some((t) => palavras(t).size < 7)) return false
  const modelo = blocos[0]![0]!
  return blocos.flat().every((t) => parecenca(t, modelo) >= 0.7)
}
