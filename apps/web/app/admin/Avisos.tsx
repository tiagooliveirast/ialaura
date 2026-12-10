import { contaDaPlataforma, telefoneDosAvisos, telefoneLegivel } from '@/lib/laura/avisos-plataforma'
import { LISTA_PLATAFORMA, situacaoModelos } from '@/lib/laura/modelos'
import { cadastrarModeloAviso, salvarTelefoneAvisos, testarAviso } from './whatsapp'

/** Onde a equipe da plataforma escolhe o WhatsApp que recebe o aviso quando um cliente pede para conectar. */
export async function Avisos({ erro: erroDaAcao, salvo }: { erro?: string; salvo?: string }) {
  const [telefone, conta] = await Promise.all([telefoneDosAvisos(), contaDaPlataforma()])
  let status: string | null = null
  let erro: string | null = null
  if (conta) {
    try {
      status = (await situacaoModelos(conta.waba_id, LISTA_PLATAFORMA))[0]?.status ?? null
    } catch (e) {
      erro = `${e instanceof Error ? e.message : 'Não foi possível consultar a Meta.'} Confira o token da Meta na Vercel e recarregue a página.`
    }
  }
  const aprovado = status === 'APPROVED'

  return (
    <section className="secao-admin" id="avisos">
      <h2>Avisos no seu WhatsApp</h2>
      {erroDaAcao && <p className="aviso aviso-erro" role="alert">{erroDaAcao}</p>}
      {salvo && <p className="aviso aviso-certo" role="status">{salvo}</p>}
      <p className="fraco">Quando um cliente pede para conectar o WhatsApp, a plataforma manda um aviso para este número.</p>
      {!conta ? (
        <p className="aviso">A sua empresa precisa ter um WhatsApp ligado (em /admin/empresa) para o aviso sair dele.</p>
      ) : erro ? (
        <p className="aviso aviso-erro">{erro}</p>
      ) : (
        <div>
          <p>
            Modelo do aviso na Meta: <span className="numero">{status ?? 'não cadastrado'}</span>
          </p>
          {status === 'REJECTED' && (
            <p className="aviso">A Meta recusou o modelo. Veja o motivo no Gerenciador do WhatsApp, em Modelos de mensagem.</p>
          )}
          {status === 'não cadastrado' && (
            <form action={cadastrarModeloAviso}>
              <button className="botao botao-claro">Cadastrar o modelo</button>
            </form>
          )}
        </div>
      )}
      <form className="formulario" action={salvarTelefoneAvisos}>
        <label className="campo">
          <span>WhatsApp que recebe os avisos</span>
          <input name="telefone" type="tel" inputMode="tel" defaultValue={telefone ? telefoneLegivel(telefone) : ''} />
          <small>Com DDD. Use um número diferente do que manda o aviso. Deixe vazio para desligar.</small>
        </label>
        <button className="botao">Salvar</button>
      </form>
      {telefone && conta && aprovado && (
        <form action={testarAviso}>
          <button className="botao botao-claro">Mandar um aviso de teste</button>
        </form>
      )}
    </section>
  )
}
