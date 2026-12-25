/**
 * Conferência da resposta da IA antes de ir para o cliente. O texto das instruções sozinho não segura:
 * em teste real ela pediu o modelo duas vezes e disse "vou marcar" sem marcar.
 */

type Turno = { autor: 'cliente' | 'laura'; texto: string }

const DADOS_DO_APARELHO = /(^|[^\p{L}])(marca|modelo|capacidade|etiqueta|foto)(?![\p{L}])/iu
const PEDIDO = /\?|me (envi|mand|inform|dig|pass)|(pode|consegue|poderia) (me )?(envi|mand|inform|diz|pass)|ajuda o técnico/i

/** A mensagem pede marca, modelo, capacidade ou foto? Olha frase por frase. */
export function pedeDadosDoAparelho(texto: string): boolean {
  return (texto.match(/[^.!?\n]+[.!?]*/g) ?? []).some((f) => DADOS_DO_APARELHO.test(f) && PEDIDO.test(f))
}

export function jaPediuDados(turnos: readonly Turno[]): boolean {
  return turnos.some((t) => t.autor === 'laura' && pedeDadosDoAparelho(t.texto))
}

const DIZ_QUE_MARCOU =
  /visita (já )?(está |foi |ficou )(marcada|agendada|confirmada)|(^|[^\p{L}])(marquei|agendei)(?![\p{L}])|visita (marcada|agendada) para/iu
const DIZ_QUE_VAI_MARCAR = /(vou|irei|estou) (já |agora )?(marcar|marcando|agendar|agendando|reservar|reservando|confirmar|confirmando)(?! com )/i
const AINDA_ESPERA_O_CLIENTE = /\?|assim que|quando você|depois que|me (diga|informe|passe|envie|mande|fale)|preciso d|falta|por favor/i

/** Diz que marcou, ou que vai marcar já, sem estar esperando mais nada do cliente. */
export function prometeVisita(texto: string): boolean {
  return DIZ_QUE_MARCOU.test(texto) || (DIZ_QUE_VAI_MARCAR.test(texto) && !AINDA_ESPERA_O_CLIENTE.test(texto))
}

export const LEMBRETE_JA_PEDIU =
  'Lembrete: você já pediu marca, modelo ou foto nesta conversa. Não peça de novo, mesmo que o cliente não tenha respondido tudo. Responda ao que ele disse e, se ele ainda não escolheu o horário, ofereça os horários da lista de vagas.'

export const CORRIGE_REPETICAO =
  'Sua resposta não foi enviada: ela pede de novo marca, modelo ou foto, que você já pediu. Escreva outra sem pedir isso. Se o cliente ainda não escolheu o horário, ofereça os horários da lista de vagas.'

export const CORRIGE_PROMESSA =
  'Sua resposta não foi enviada: ela diz que a visita foi ou vai ser marcada, mas nada foi marcado. Se o cliente já escolheu o horário e informou nome e endereço com número, chame marcar_visita agora. Se falta algum desses dados, pergunte só o que falta. Nunca invente nome, endereço ou horário.'
