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

// Tudo comparado sem acento e em minúsculas: cliente escreve "nao gostei", "pessimo".
const RUIM = '\\b(ruim|pessim|horrive|fraco|frio|mal\\b|robotizad|grosseir|demorad)'
const ATENDIMENTO = '\\b(atendimento|atendente|atendid[oa]|voces|empresa|tecnico|servico de voces|resposta)\\b'
const RECLAMOU = new RegExp(
  [
    `nao (gostei|curti|estou gostando|to gostando)`,
    `${ATENDIMENTO}(?!.{0,25}\\b(barulho|cheiro)\\b).{0,25}${RUIM}`,
    `${RUIM}.{0,12}${ATENDIMENTO}`,
    `mal atendid`, `decepcion`, `insatisfeit`, `reclama(r|cao|ndo)\\b`, `falta de (respeito|educacao|atencao)`, `descaso`,
    `que (demora|absurdo)`, `demora(m|ndo)? (muito |demais )?(para|pra|a) (me )?(responder|atender)`,
    `(tecnico|ninguem|voces) nao (veio|vieram|apareceu|apareceram)`, `(parece|falando com|falar com) (um )?robo\\b`,
  ].join('|'),
)
const NAO_QUER_CANCELAR = /\b(nao|nem|sem) (quero |vou |precisa |precisar |vamos )?(cancel|desmarc|desist)/
const QUER_CANCELAR = /\b(cancel|desmarc|desist)|nao (quero|vou querer|preciso|precisa|precisam)( vir)? mais\b(?! (de|do|da|foto|informa))|nao precisa(m)? vir\b/
const ACHOU_CARO = /\b(achei|ta|esta|muito|meio|ficou|e) (muito |meio |bem )?car[oa]\b|\bdesconto|mais barato|mais em conta|puxado|salgado|visita gratis|sem cobrar|outr[ao]s? (empresa|tecnico|lugar).{0,30}cobra/
// Segurança e luto têm regra própria em SITUAÇÕES HUMANAS e vêm antes de tudo.
const RISCO_OU_LUTO = /vaza(ndo|mento)? .{0,6}gas|cheiro (de|a) (gas|queimado)|faisca|fumaca|choque|pegando fogo|pegou fogo|falec|morreu|velorio|enterro|luto\b/

const simples = (t: string) =>
  t.replace(/\[O que aparece na foto:[^\]]*\]/g, '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const querCancelar = (t: string) => QUER_CANCELAR.test(t) && !NAO_QUER_CANCELAR.test(t)

/** O que o cliente mandou depois da última resposta da Laura. */
function falaAtual(turnos: readonly Turno[]): { fala: string; antes: Turno[] } {
  let i = turnos.length
  while (i > 0 && turnos[i - 1]!.autor === 'cliente') i--
  return { fala: turnos.slice(i).map((t) => t.texto).join('\n'), antes: turnos.slice(0, i) }
}

/** Lembrete para o momento da conversa. Null = nenhum cuidado especial. */
export function lembreteDoMomento(turnos: readonly Turno[], temVisita: boolean): string | null {
  const { fala: original, antes } = falaAtual(turnos)
  const fala = simples(original)
  if (!fala || RISCO_OU_LUTO.test(fala)) return null
  const cancelar = temVisita && querCancelar(fala)
  // Pediu para cancelar na fala anterior e a Laura respondeu perguntando: agora é a resposta dele.
  const i = antes.length - 1
  const falaAnterior = antes[i]?.autor === 'laura' ? simples(falaAtual(antes.slice(0, i)).fala) : ''
  const jaPerguntou = temVisita && querCancelar(falaAnterior) && antes[i]!.texto.includes('?')

  if (RECLAMOU.test(fala)) {
    return [
      'MOMENTO: o cliente está reclamando ou decepcionado. Nesta resposta:',
      cancelar || (jaPerguntou && !NAO_QUER_CANCELAR.test(fala)) ? '1. Ele quer cancelar: chame desmarcar_visita agora, sem tentar convencer, e guarde a reclamação no motivo.' : '1. Não ofereça horário nem venda nada agora.',
      '2. Chame também passar_para_humano, com a reclamação no motivo: alguém da equipe precisa falar com ele.',
      '3. Escreva como uma pessoa que se importa: peça desculpa de verdade citando o que o incomodou, sem se justificar; peça para ele contar o que aconteceu e diga que o responsável vai ler e responder por aqui. Não use "estou à disposição".',
    ].join('\n')
  }
  if (jaPerguntou) {
    return 'MOMENTO: o cliente pediu para cancelar e você já perguntou o motivo. Se ele aceitou outro dia ou horário, remarque com remarcar_visita. Senão, chame desmarcar_visita agora, com o motivo que ele deu. Não pergunte de novo e não insista. Responda ao motivo dele com carinho e deixe a porta aberta, sem frase pronta.'
  }
  if (cancelar) {
    return 'MOMENTO: o cliente quer cancelar. Se ele já contou o motivo ou já resolveu o problema, chame desmarcar_visita agora e responda ao motivo dele. Se não contou, antes de cancelar diga que tudo bem e pergunte, com interesse e uma vez só, o que aconteceu; se o problema for o dia ou o horário, ofereça outro. Uma pergunta só, curta e sem pressão.'
  }
  // Orçamento recusado tem regra própria (não insistir).
  if (ACHOU_CARO.test(fala) && !/\bagora nao\b/.test(fala)) {
    return 'MOMENTO: o cliente está pesando o preço. Mostre que entende, sem se defender. Explique em uma ou duas frases o que ele recebe pelo valor, usando só as condições desta empresa (deslocamento até a casa dele, avaliação do técnico, abatimento, garantia). Não dê desconto, não fale mal de concorrente e não invente nada. Termine com uma pergunta fácil para seguir.'
  }
  if (antes.length === 0) {
    return 'MOMENTO: é o primeiro contato. Se ele contou um problema, comece com uma frase curta e verdadeira sobre o incômodo que esse problema causa e diga que vão resolver; só depois faça a sua pergunta. Não comece com "Entendi que".'
  }
  return null
}
