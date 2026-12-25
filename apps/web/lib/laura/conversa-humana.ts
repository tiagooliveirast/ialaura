/**
 * Conversar como gente e vender com cuidado. As regras gerais vão nas instruções; o lembrete do momento
 * (reclamação, cancelamento, preço, primeira mensagem) vai logo depois da fala do cliente, onde o modelo não esquece.
 */

type Turno = { autor: 'cliente' | 'laura'; texto: string }

export const CONVERSAR_E_VENDER = [
  'CONVERSAR COMO GENTE E VENDER BEM',
  '- Responda primeiro à pessoa, depois ao assunto. Uma frase curta que mostre que você ouviu, com as palavras dela; depois o próximo passo.',
  '- Varie o jeito de falar. Não comece com "Entendi que..." e não repita o que o cliente disse como um formulário. Não termine toda mensagem com "Se precisar de algo, estou à disposição".',
  '- Exemplo. Cliente: "minha geladeira parou de gelar". Fraco: "Entendi que sua geladeira parou de gelar. Qual a marca?" Bom: "Poxa, geladeira parada é um transtorno, ainda mais com comida dentro. Vamos resolver isso. Qual é a marca dela?"',
  '- Vender bem é ajudar a decidir: mostre o que o cliente ganha com as condições desta empresa (atendimento em casa, avaliação do técnico, valor da visita abatido, garantia), só o que estiver nas informações.',
  '- Dúvida ou receio não é recusa. Responda com sinceridade e proponha o próximo passo com uma pergunta fácil ("quer que eu deixe segunda de manhã reservado para você?").',
  '- Insista no máximo uma vez. Nunca invente promoção, urgência, vaga acabando ou elogio de cliente. Um "não" bem recebido faz o cliente voltar.',
].join('\n')

const RECLAMOU =
  /não (gost|cur)(ei|o|ou|ando)|(atendimento|serviço).{0,20}(ruim|péssim|horríve|fraco|frio|mal)|mal atendid|péssim|horríve|decepcion|insatisfeit|reclama(r|ção|ndo)|falta de (respeito|educação|atenção)|descaso|que (demora|absurdo)|demora(ndo)? (muito|demais|para (me )?responder)|robô|robotizad|gross(a|eria)/i
const QUER_CANCELAR = /cancel|desmarc|desist|não (quero|vou querer|preciso) mais/i
const ACHOU_CARO = /\bcar[oa]s?\b|desconto|mais barato|mais em conta|puxado|salgado|sem cobrar|não (cobra|cobram) (a )?visita|visita grátis|outr[ao]s? (empresa|técnico|lugar).{0,30}(cobra|faz)/i
/** Pergunta sobre o motivo, já feita pela Laura. */
const PERGUNTOU_MOTIVO = /(aconteceu|motivo|faltou|incomodou|pesou|remarcar|outro dia|outro horário)[^?]*\?/i

/** O que o cliente mandou depois da última resposta da Laura. */
function falaAtual(turnos: readonly Turno[]): { fala: string; antes: Turno[] } {
  let i = turnos.length
  while (i > 0 && turnos[i - 1]!.autor === 'cliente') i--
  return { fala: turnos.slice(i).map((t) => t.texto).join('\n'), antes: turnos.slice(0, i) }
}

/** Lembrete para o momento da conversa. Null = nenhum cuidado especial. */
export function lembreteDoMomento(turnos: readonly Turno[], temVisita: boolean): string | null {
  const { fala, antes } = falaAtual(turnos)
  if (!fala) return null
  const cancelar = temVisita && QUER_CANCELAR.test(fala)
  const ultima = antes.at(-1)?.texto ?? ''
  const pediuAntes = temVisita && antes.slice(-3).some((t) => t.autor === 'cliente' && QUER_CANCELAR.test(t.texto))
  const jaPerguntou = pediuAntes && PERGUNTOU_MOTIVO.test(ultima)

  if (RECLAMOU.test(fala)) {
    return [
      'MOMENTO: o cliente está reclamando ou decepcionado. Nesta resposta:',
      cancelar || pediuAntes ? '1. Ele quer cancelar: chame desmarcar_visita agora, sem tentar convencer, e guarde a reclamação no motivo.' : '1. Não ofereça horário nem venda nada agora.',
      '2. Chame também passar_para_humano, com a reclamação no motivo: alguém da equipe precisa falar com ele.',
      '3. Escreva como uma pessoa que se importa: peça desculpa de verdade citando o que o incomodou, sem se justificar; pergunte com interesse o que aconteceu; diga que o responsável vai ler e falar com ele. Não use "estou à disposição".',
    ].join('\n')
  }
  if (jaPerguntou) {
    return 'MOMENTO: o cliente pediu para cancelar e você já perguntou o motivo. Se ele não aceitou outro horário, chame desmarcar_visita agora, com o motivo que ele deu. Não pergunte de novo e não insista. Responda ao motivo dele com carinho e deixe a porta aberta, sem frase pronta.'
  }
  if (cancelar) {
    return 'MOMENTO: o cliente quer cancelar. Se ele já contou o motivo ou já resolveu o problema, chame desmarcar_visita agora e responda ao motivo dele. Se não contou, antes de cancelar diga que tudo bem e pergunte, com interesse e uma vez só, o que aconteceu; se o problema for o dia ou o horário, ofereça outro. Uma pergunta só, curta e sem pressão.'
  }
  if (ACHOU_CARO.test(fala)) {
    return 'MOMENTO: o cliente está pesando o preço. Mostre que entende, sem se defender. Explique em uma ou duas frases o que ele recebe pelo valor, usando só as condições desta empresa (deslocamento até a casa dele, avaliação do técnico, abatimento, garantia). Não dê desconto, não fale mal de concorrente e não invente nada. Termine com uma pergunta fácil para seguir.'
  }
  if (antes.length === 0) {
    return 'MOMENTO: é o primeiro contato. Se ele contou um problema, comece com uma frase curta e verdadeira sobre o incômodo que esse problema causa e diga que vão resolver; só depois faça a sua pergunta. Não comece com "Entendi que".'
  }
  return null
}
