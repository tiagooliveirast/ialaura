import type { Metadata } from 'next'
import { dataCurta, reais, ROTULO_PERIODO, type Periodo } from '@ialaura/shared'
import { exigirMembro } from '@/lib/sessao'
import { decidir, enviarAoCliente } from './acoes'

export const metadata: Metadata = { title: 'Orçamentos' }
export const dynamic = 'force-dynamic'

type Linha = {
  id: string
  data: string
  periodo: Periodo
  aprovacao: 'diagnostico' | 'enviado'
  descricao: string | null
  diagnostico: string | null
  diagnostico_pecas: string | null
  orcamento_centavos: number | null
  cliente: { nome: string; telefone: string; bairro: string | null } | null
  tecnico: { nome: string } | null
  fotos: Array<{ url: string; momento: string }>
}

const OK: Record<string, string> = {
  enviado: 'Orçamento enviado. Quando o cliente aprovar, o técnico recebe a liberação.',
  aprovado: 'Serviço liberado para o técnico.',
  recusado: 'Registrado. O técnico já pode encerrar a visita.',
}

export default async function Orcamentos({ searchParams }: { searchParams: Promise<{ erro?: string; ok?: string }> }) {
  const { erro, ok } = await searchParams
  const { sb, empresa } = await exigirMembro()
  const [{ data, error }, { data: cfg }] = await Promise.all([
    sb
      .from('atendimentos')
      .select(
        'id, data, periodo, aprovacao, descricao, diagnostico, diagnostico_pecas, orcamento_centavos, cliente:clientes(nome, telefone, bairro), tecnico:membros(nome), fotos:atendimento_fotos(url, momento)',
      )
      .eq('empresa_id', empresa.id)
      .in('aprovacao', ['diagnostico', 'enviado'])
      .not('status', 'in', '(cancelado,nao_compareceu,finalizado)')
      .order('diagnostico_em')
      .limit(50),
    sb.from('empresas').select('orcamento_pela_equipe').eq('id', empresa.id).single(),
  ])
  const linhas = (data ?? []) as unknown as Linha[]

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Orçamentos</h1>
          <p className="apoio">O que os técnicos encontraram e espera o valor ou a resposta do cliente.</p>
        </div>
        <a className="botao botao-claro" href="/painel/orcamentos">
          Atualizar
        </a>
      </div>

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
                  {l.aprovacao === 'diagnostico' ? 'Esperando você' : 'Esperando o cliente'}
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
              {l.aprovacao === 'enviado' && l.orcamento_centavos != null && (
                <p className="visita-descricao">
                  Enviado ao cliente: <strong className="numero">{reais(l.orcamento_centavos)}</strong>
                </p>
              )}

              <form className="finalizar" action={enviarAoCliente}>
                <input type="hidden" name="id" value={l.id} />
                <label className="campo">
                  <span>Serviço, como o cliente vai ler</span>
                  <input name="servico" maxLength={200} defaultValue={(l.diagnostico ?? '').slice(0, 200)} />
                </label>
                <label className="campo">
                  <span>Valor total, com peças</span>
                  <input
                    name="valor"
                    inputMode="decimal"
                    maxLength={12}
                    required
                    defaultValue={l.orcamento_centavos != null ? (l.orcamento_centavos / 100).toFixed(2).replace('.', ',') : ''}
                  />
                </label>
                <button className="botao">{l.aprovacao === 'enviado' ? 'Enviar de novo' : 'Enviar para o cliente aprovar'}</button>
                <details className="detalhe">
                  <summary>Já combinei com o cliente</summary>
                  <label className="campo">
                    <span>Se não aprovou, o que pesou? (opcional)</span>
                    <input name="motivo" maxLength={300} />
                  </label>
                  <div className="visita-acoes">
                    <button className="botao" formAction={decidir} name="decisao" value="aprovado">
                      Cliente aprovou
                    </button>
                    <button className="botao botao-claro" formAction={decidir} name="decisao" value="recusado">
                      Cliente não quis
                    </button>
                  </div>
                </details>
              </form>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
