/**
 * Conferência da resposta da IA antes de ir para o cliente. O texto das instruções sozinho não segura:
 * em teste real ela pediu o modelo duas vezes e disse "vou marcar" sem marcar.
 */

type Turno = { autor: 'cliente' | 'laura'; texto: string }

const frases = (texto: string) => (texto.match(/[^.!?\n]+[.!?]*/g) ?? []).map((f) => f.trim())

// "marca" também é verbo ("que dia a gente marca?"): só conta como dado do aparelho.
const DADOS_DO_APARELHO = /(^|[^\p{L}])((?<!(gente|você|já|te|se|dia|horário|só) )marca|modelo|capacidade|etiqueta|foto)(?![\p{L}])/iu
const PEDIDO = /\?|me (envi|mand|inform|dig|pass)|(pode|consegue|poderia) (me )?(envi|mand|inform|diz|pass)|^(e )?(manda|mande|envia|envie|informe)\b|ajuda o técnico/i
const SO_AUTORIZA = /^(pode|claro|sim|isso)\b[^?]*$/i

/** A mensagem pede marca, modelo, capacidade ou foto? "Pode mandar a foto!" é só um sim ao cliente. */
export function pedeDadosDoAparelho(texto: string): boolean {
  return frases(texto).some((f) => DADOS_DO_APARELHO.test(f) && PEDIDO.test(f) && !SO_AUTORIZA.test(f))
}

export function jaPediuDados(turnos: readonly Turno[]): boolean {
  return turnos.some((t) => t.autor === 'laura' && pedeDadosDoAparelho(t.texto))
}

const NAO_E_PROMESSA = /\?|\b(não|nunca|nem)\b|assim que|quando (você|o cliente)|depois (que|de)|após|\bse (você|quiser|preferir)|\b(com|toda|cada|uma) (a |sua )?visita/i
const FEITO_AGORA = /\b(re|des)?(marquei|agendei|reservei)\b/i
const ESTA_MARCADO = /visita( técnica)?,?( já)?( está| foi| ficou)? (re)?(marcada|agendada|confirmada)|^((prontinho|pronto|perfeito|ok|certo|tudo|já|está|ficou)[ ,]*)*(marcado|agendado|confirmado)\b/i
const VAI_FAZER =
  /\b(vou|irei|estou)( (já|agora|te|lhe|então|deixar))* ((re|des)?(marcar|marcando|marcad[oa]|agendar|agendando|agendad[oa])|reservar|reservando)\b|\bvou confirmar (agora|já|a visita|sua visita|a sua visita|o agendamento)/i
const PEDE_O_QUE_FALTA = /\b(nome|endereço|número|bairro|rua|horário|período|dia|prefere|melhor|pode ser)\b/i

/**
 * Diz que marcou, ou que vai marcar já, sem esperar mais nada do cliente.
 * Quem já tem visita pode ouvir "sua visita está marcada"; mudança nova sem ferramenta continua sendo promessa.
 */
export function prometeVisita(texto: string, temVisita = false): boolean {
  const partes = frases(texto)
  const afirma = partes.filter((f) => !NAO_E_PROMESSA.test(f))
  if (afirma.some((f) => FEITO_AGORA.test(f) || (!temVisita && ESTA_MARCADO.test(f)))) return true
  const aindaPergunta = partes.some((f) => PEDE_O_QUE_FALTA.test(f) && (f.endsWith('?') || /me (diga|inform|pass|envi|mand|fal)|por favor|preciso/i.test(f)))
  return !aindaPergunta && afirma.some((f) => VAI_FAZER.test(f))
}

export const LEMBRETE_JA_PEDIU =
  'Lembrete: você já pediu marca, modelo ou foto nesta conversa. Não peça de novo, mesmo que o cliente não tenha respondido tudo. Responda ao que ele disse e, se ele ainda não escolheu o horário, ofereça os horários da lista de vagas.'

export const CORRIGE_REPETICAO =
  'Sua resposta não foi enviada: ela pede de novo marca, modelo ou foto, que você já pediu. Escreva outra sem pedir isso. Se o cliente ainda não escolheu o horário, ofereça os horários da lista de vagas.'

export const CORRIGE_PROMESSA =
  'Sua resposta não foi enviada: ela diz que a visita foi ou vai ser marcada (ou mudada), mas nada foi feito na agenda. Se o cliente já escolheu o horário e informou nome e endereço com número, chame marcar_visita agora (ou remarcar_visita / desmarcar_visita, se for uma visita que ele já tem). Se falta algum desses dados, pergunte só o que falta. Nunca invente nome, endereço ou horário.'
