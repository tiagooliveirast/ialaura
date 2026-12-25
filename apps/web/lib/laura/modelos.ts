import { ErroWhatsapp } from '@/lib/whatsapp'

/**
 * Modelos de mensagem (templates) que a Laura usa para puxar conversa fora da janela de 24h.
 * São cadastrados automaticamente na conta de WhatsApp de cada empresa quando o número é ligado,
 * e a Meta aprova em minutos a algumas horas. Categoria Utilidade, português do Brasil.
 */
export const MODELOS = {
  lembreteVespera: {
    nome: 'laura_lembrete_visita',
    texto:
      'Olá, {{1}}! Passando para lembrar da sua visita técnica com a {{2}} amanhã {{3}}. Se precisar remarcar, é só responder esta mensagem.',
    exemplo: ['Maria', 'Sheik Manutenções', 'pela manhã'],
  },
  confirmarVisita: {
    nome: 'laura_confirmar_visita',
    texto:
      'Olá, {{1}}! Sua visita técnica com a {{2}} está marcada para amanhã, {{3}}. Podemos confirmar? Se não puder, é só tocar em "Preciso remarcar" que a gente acerta outro dia.',
    exemplo: ['Maria', 'Sheik Manutenções', 'pela manhã'],
    botoes: ['Confirmo', 'Preciso remarcar'],
  },
  cobrarConfirmacao: {
    nome: 'laura_confirmacao_pendente',
    texto:
      'Olá, {{1}}! Ainda não recebemos a confirmação da sua visita de amanhã, {{2}}. O técnico pode ir? Se não for um bom dia, a gente remarca sem problema.',
    exemplo: ['Maria', 'pela manhã'],
    botoes: ['Pode vir', 'Preciso remarcar'],
  },
  manutencaoTecnico: {
    nome: 'laura_manutencao_tecnico',
    texto: 'Manutenção programada em 7 dias: {{1}}, {{2}}, no endereço {{3}}. Confira peças e materiais antes do dia.',
    exemplo: ['João Souza', 'terça-feira, 12/05, manhã', 'Rua das Flores, 120, Itapuã'],
  },
  pesquisa: {
    // v2: a Meta recusa modelo que termina com variável; o texto agora fecha com uma frase.
    nome: 'laura_pesquisa_satisfacao_v2',
    texto:
      'Olá, {{1}}! Obrigado por chamar a {{2}}. Pode avaliar o atendimento em menos de um minuto? {{3}} Sua opinião ajuda muito a gente.',
    exemplo: ['Maria', 'Sheik Manutenções', 'https://ialaura.vercel.app/p/exemplo'],
  },
  retomarOrcamento: {
    nome: 'laura_retomar_orcamento',
    texto:
      'Olá, {{1}}! Aqui é da {{2}}. Conseguiu pensar no orçamento de {{3}} para o conserto? Se quiser, já deixo o técnico agendado. Se ficou alguma dúvida, é só me falar.',
    exemplo: ['Maria', 'Sheik Manutenções', 'R$ 350,00'],
    botoes: ['Quero agendar', 'Tenho uma dúvida', 'Agora não'],
  },
  cobrancaPix: {
    nome: 'laura_cobranca_pix',
    texto:
      'Olá, {{1}}! Obrigado por escolher a {{2}}. O valor do serviço ficou em {{3}}. Para pagar por Pix, a chave é {{4}}, em nome de {{5}}. Qualquer dúvida, é só responder esta mensagem.',
    exemplo: ['Maria', 'Sheik Manutenções', 'R$ 350,00', '71999990000', 'Tiago Oliveira'],
  },
  resumoDoDia: {
    nome: 'laura_resumo_do_dia',
    texto:
      'Resumo de hoje na {{1}}: a Laura conversou com {{2}} clientes e marcou {{3}} visitas ({{4}} fora do horário). Para amanhã: {{5}}. Os detalhes estão no seu painel.',
    exemplo: ['Sheik Manutenções', '14', '5', '2', '4 visitas, 1 ainda sem confirmação'],
  },
  tecnicoACaminhoPrevisao: {
    nome: 'laura_tecnico_a_caminho_previsao',
    texto: 'Olá, {{1}}! O técnico {{2}} da {{3}} já está a caminho e deve chegar em cerca de {{4}}. Até já!',
    exemplo: ['Maria', 'Carlos', 'Sheik Manutenções', '30 minutos'],
  },
  orcamentoParaAprovar: {
    nome: 'laura_orcamento_para_aprovar',
    texto:
      'Olá, {{1}}! Aqui é da {{2}}. Segue o orçamento do conserto: {{3}}. Valor: {{4}}. Se estiver de acordo, toque em "Aprovo o conserto" que a gente agenda. Se ficou alguma dúvida, é só responder.',
    exemplo: ['Maria', 'Sheik Manutenções', 'troca do compressor da geladeira', 'R$ 650,00'],
    botoes: ['Aprovo o conserto', 'Tenho uma dúvida'],
  },
  diagnosticoPronto: {
    nome: 'laura_diagnostico_pronto',
    texto:
      'Diagnóstico pronto na {{1}}: visita de {{2}}, enviado por {{3}}. Abra Orçamentos no painel da IA Laura para passar o valor ao cliente.',
    exemplo: ['Sheik Manutenções', 'Maria', 'Carlos'],
  },
  retornoManutencao: {
    nome: 'laura_retorno_manutencao',
    texto:
      'Olá, {{1}}! Aqui é da {{2}}. Já faz {{3}} desde o último serviço de {{4}} na sua casa. Quer que a gente agende a manutenção para manter tudo funcionando bem?',
    exemplo: ['Maria', 'Sheik Manutenções', '6 meses', 'limpeza de ar-condicionado'],
    botoes: ['Quero agendar', 'Agora não'],
  },
  tecnicoACaminho: {
    nome: 'laura_tecnico_a_caminho',
    texto: 'Olá, {{1}}! O técnico {{2}} da {{3}} já está a caminho da sua casa.',
    exemplo: ['Maria', 'Carlos', 'Sheik Manutenções'],
  },
} as const

/**
 * Modelos da própria plataforma (avisos para a equipe da IA Laura). Ficam só na conta de WhatsApp da
 * empresa do admin, nunca na conta dos clientes.
 */
export const MODELOS_PLATAFORMA = {
  avisoPedidoConexao: {
    nome: 'laura_aviso_pedido_conexao',
    texto:
      'Novo pedido na IA Laura: a empresa {{1}} pediu para conectar o WhatsApp {{2}}. Abra a área de administração para ligar o número.',
    exemplo: ['Sheik Manutenções', '(71) 99999-0000'],
  },
} as const

type Modelo = { nome: string; texto: string; exemplo: readonly string[]; botoes?: readonly string[] }
const LAURA: readonly Modelo[] = Object.values(MODELOS)

/** Texto do modelo com os parâmetros preenchidos, para guardar na conversa o que o cliente recebeu. */
export function textoDoModelo(texto: string, parametros: string[]): string {
  return texto.replace(/\{\{(\d+)\}\}/g, (_, n: string) => parametros[Number(n) - 1] ?? '')
}

const VERSAO = process.env.WHATSAPP_GRAPH_VERSION ?? 'v25.0'

export type SituacaoModelo = { nome: string; status: string }

function token(): string {
  const t = process.env.WHATSAPP_ACCESS_TOKEN
  if (!t) throw new ErroWhatsapp('Falta WHATSAPP_ACCESS_TOKEN no ambiente.')
  return t
}

/** Situação de cada modelo da Laura na conta (APPROVED, PENDING, REJECTED ou "não cadastrado"). */
export async function situacaoModelos(wabaId: string, lista: readonly Modelo[] = LAURA): Promise<SituacaoModelo[]> {
  const resp = await fetch(
    `https://graph.facebook.com/${VERSAO}/${wabaId}/message_templates?fields=name,status&limit=200`,
    { headers: { Authorization: `Bearer ${token()}` } },
  )
  const dados = (await resp.json().catch(() => ({}))) as { data?: Array<{ name: string; status: string }>; error?: { message?: string } }
  if (!resp.ok) throw new ErroWhatsapp(`Não foi possível ler os modelos: ${dados.error?.message ?? resp.status}`)
  const existentes = new Map((dados.data ?? []).map((m) => [m.name, m.status]))
  return lista.map((m) => ({ nome: m.nome, status: existentes.get(m.nome) ?? 'não cadastrado' }))
}

/** Cadastra os modelos que faltam. Os que já existem ficam como estão. */
export async function cadastrarModelos(wabaId: string, lista: readonly Modelo[] = LAURA): Promise<SituacaoModelo[]> {
  const atuais = await situacaoModelos(wabaId, lista)
  const faltando = new Set(atuais.filter((s) => s.status === 'não cadastrado').map((s) => s.nome))

  const falhas: string[] = []
  for (const m of lista) {
    if (!faltando.has(m.nome)) continue
    const resp = await fetch(`https://graph.facebook.com/${VERSAO}/${wabaId}/message_templates`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: m.nome,
        language: 'pt_BR',
        category: 'UTILITY',
        components: [
          { type: 'BODY', text: m.texto, example: { body_text: [m.exemplo] } },
          ...(m.botoes
            ? [{ type: 'BUTTONS', buttons: m.botoes.map((text) => ({ type: 'QUICK_REPLY', text })) }]
            : []),
        ],
      }),
    })
    if (!resp.ok) {
      const dados = (await resp.json().catch(() => ({}))) as {
        error?: { message?: string; error_user_msg?: string; error_subcode?: number }
      }
      const motivo = dados.error?.error_user_msg ?? dados.error?.message ?? String(resp.status)
      // Já existe (por exemplo, cadastrado agora há pouco por outro clique): não é erro, segue para o próximo.
      if (dados.error?.error_subcode === 2388023 || /já existe|already exists/i.test(motivo)) continue
      falhas.push(`"${m.nome}": ${motivo}`)
    }
  }
  if (falhas.length) throw new ErroWhatsapp(`A Meta recusou ${falhas.length} modelo(s). ${falhas.join(' · ')}`)
  return situacaoModelos(wabaId, lista)
}

/** Os modelos de aviso da plataforma, para listar e cadastrar só na conta do admin. */
export const LISTA_PLATAFORMA: readonly Modelo[] = Object.values(MODELOS_PLATAFORMA)
