import type { Metadata } from 'next'
import { dataCurta, reais, ROTULO_PERIODO, type Periodo } from '@ialaura/shared'
import { AtualizarSozinho } from '@/components/AtualizarSozinho'
import { BotaoEnviar } from '@/components/BotaoEnviar'
import { exigirMembro } from '@/lib/sessao'
import { clienteAprovou, encerrarSemServico, enviarAoCliente, reabrir } from './acoes'

export const metadata: Metadata = { title: 'Orçamentos' }
export const dynamic = 'force-dynamic'

type Linha = {
  id: string
  data: string
  periodo: Periodo
  aprovacao: 'diagnostico' | 'enviado' | 'aprovado' | 'recusado'
  orcamento_servico: string | null
  descricao: string | null
  diagnostico: string | null
  diagnostico_pecas: string | null
  orcamento_centavos: number | null
  cliente: { nome: string; telefone: string; bairro: string | null } | null
  tecnico: { nome: string } | null
  fotos: Array<{ url: string; momento: string }>
}

const OK: Record<string, string> = {
  enviado: 'Orçamento enviado. Quando o cliente aprovar, a liberação aparece no celular do técnico.',
  aprovado: 'Serviço liberado. O técnico vê a liberação no celular em até 30 segundos.',
  recusado: 'Registrado. O técnico já pode encerrar a visita.',
  reabrir: 'Reaberto. O técnico pode corrigir o diagnóstico e você passa o novo valor.',
}

const ETIQUETA = {
  diagnostico: 'Esperando você',
  enviado: 'Esperando o cliente',
  aprovado: 'Liberado para o técnico',
  recusado: 'Encerrar sem serviço',
} as const

const emReais = (c: number | null) => (c != null ? (c / 100).toFixed(2).replace('.', ',') : '')

export default async function Orcamentos({ searchParams }: { searchParams: Promise<{ erro?: string; ok?: string }> }) {
  const { erro, ok } = await searchParams
  const { sb, empresa } = await exigirMembro()
  const [{ data, error }, { data: cfg }] = await Promise.all([
    sb
      .from('atendimentos')
      .select(
        'id, data, periodo, aprovacao, descricao, diagnostico, diagnostico_pecas, orcamento_centavos, orcamento_servico, cliente:clientes(nome, telefone, bairro), tecnico:membros(nome), fotos:atendimento_fotos(url, momento)',
      )
      .eq('empresa_id', empresa.id)
      .not('aprovacao', 'is', null)
      .not('status', 'in', '(cancelado,nao_compareceu,finalizado)')
      .order('diagnostico_em')
      .limit(50),
    sb.from('empresas').select('orcamento_pela_equipe').eq('id', empresa.id).single(),
  ])
  // Quem espera uma decisão sua vem primeiro.
  const ordem = ['diagnostico', 'enviado', 'aprovado', 'recusado']
  const linhas = ((data ?? []) as unknown as Linha[]).sort((x, y) => ordem.indexOf(x.aprovacao) - ordem.indexOf(y.aprovacao))

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Orçamentos</h1>
          <p className="apoio">O que os técnicos encontraram e espera o valor ou a resposta do cliente.</p>
        </div>
      </div>
      <AtualizarSozinho segundos={30} />

      {(erro || error) && (
        <p className="aviso aviso-erro" role="alert">
          {erro ?? `Não foi possível carregar os orçamentos: ${error?.message}`}
        </p>
      )}
      {ok && OK[ok] && (
        <p className="aviso aviso-certo" role="status">
          {OK[ok]}
        </p>
      )}
      {cfg && !cfg.orcamento_pela_equipe && (
        <p className="aviso">
          Hoje o próprio técnico passa o orçamento. Para a assistência passar, ligue em <a href="/painel/configuracoes">Configurações</a>.
        </p>
      )}

      {linhas.length === 0 && !error ? (
        <p className="vazio">Nenhum orçamento esperando.</p>
      ) : (
        <ul className="visitas">
          {linhas.map((l) => (
            <li key={l.id} className="painel">
              <p className="visita-quando numero">
                {dataCurta(l.data)} · {ROTULO_PERIODO[l.periodo]}
                <span className={`etiqueta ${l.aprovacao === 'diagnostico' ? 'etiqueta-atencao' : ''}`}>
                  {ETIQUETA[l.aprovacao]}
                </span>
              </p>
              <p className="visita-cliente">{l.cliente?.nome ?? 'Cliente removido'}</p>
              <p className="fraco numero">{[l.cliente?.bairro, l.cliente?.telefone, l.tecnico && `técnico ${l.tecnico.nome}`].filter(Boolean).join(' · ')}</p>
              {l.descricao && <p className="visita-descricao">Pedido: {l.descricao}</p>}
              <p className="visita-descricao">
                <strong>Defeito:</strong> {l.diagnostico}
              </p>
              {l.diagnostico_pecas && (
                <p className="visita-descricao">
                  <strong>Peças:</strong> {l.diagnostico_pecas}
                </p>
              )}
              {l.fotos.length > 0 && (
                <p className="mapas">
                  {l.fotos.map((f, i) => (
                    <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer">
                      Foto {i + 1} ({f.momento})
                    </a>
                  ))}
                </p>
              )}
              {l.aprovacao !== 'diagnostico' && l.orcamento_centavos != null && (
                <p className="visita-descricao">
                  Orçamento: <strong className="numero">{reais(l.orcamento_centavos)}</strong>
                </p>
              )}

              {l.aprovacao === 'aprovado' || l.aprovacao === 'recusado' ? (
                <form action={reabrir} className="orcamento-acoes">
                  <input type="hidden" name="id" value={l.id} />
                  <BotaoEnviar claro>Refazer o orçamento</BotaoEnviar>
                </form>
              ) : (
                <div className="orcamento-acoes">
                  <form className="finalizar" action={enviarAoCliente}>
                    <input type="hidden" name="id" value={l.id} />
                    <label className="campo">
                      <span>Serviço, como o cliente vai ler</span>
                      <input name="servico" maxLength={200} required defaultValue={l.orcamento_servico ?? (l.diagnostico ?? '').slice(0, 200)} />
                    </label>
                    <label className="campo">
                      <span>Valor total, com peças</span>
                      <input name="valor" inputMode="decimal" maxLength={12} required defaultValue={emReais(l.orcamento_centavos)} />
                    </label>
                    <BotaoEnviar>{l.aprovacao === 'enviado' ? 'Enviar de novo' : 'Enviar para o cliente aprovar'}</BotaoEnviar>
                  </form>
                  <details className="detalhe">
                    <summary>Já combinei com o cliente</summary>
                    <form className="finalizar" action={clienteAprovou}>
                      <input type="hidden" name="id" value={l.id} />
                      <label className="campo">
                        <span>Valor combinado (deixe vazio se for garantia ou sem cobrança)</span>
                        <input name="valor" inputMode="decimal" maxLength={12} defaultValue={emReais(l.orcamento_centavos)} />
                      </label>
                      <BotaoEnviar claro>Liberar o serviço</BotaoEnviar>
                    </form>
                    <form className="finalizar" action={encerrarSemServico}>
                      <input type="hidden" name="id" value={l.id} />
                      <label className="campo">
                        <span>Valor que o cliente não aprovou (deixe vazio se não houve orçamento)</span>
                        <input name="valor" inputMode="decimal" maxLength={12} defaultValue={emReais(l.orcamento_centavos)} />
                        <small>Com valor, a Laura volta a falar com o cliente em 3 dias.</small>
                      </label>
                      <label className="campo">
                        <span>O que pesou? (opcional)</span>
                        <input name="motivo" maxLength={300} />
                      </label>
                      <BotaoEnviar claro>Encerrar sem serviço</BotaoEnviar>
                    </form>
                  </details>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
