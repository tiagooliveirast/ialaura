import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { lerConhecimento } from '@/lib/laura/conhecimento'
import { exigirMembro } from '@/lib/sessao'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { numeroDoWhatsapp } from '@/lib/whatsapp'
import { telefoneLegivel } from '@/lib/laura/avisos-plataforma'
import { desconectarWhatsapp, pausarWhatsapp, pedirConexaoWhatsapp, salvarConfiguracoes } from './acoes'

export const metadata: Metadata = { title: 'Configurações' }

type Empresa = {
  vagas_por_periodo: number
  link_avaliacao_google: string | null
  mostrar_valores_tv: boolean
  resumo_diario: boolean
  tecnico_ve_valores: boolean
  orcamento_pela_equipe: boolean
  resumo_telefone: string | null
  conhecimento: unknown
  telefone: string | null
}

export default async function Configuracoes({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; salvo?: string }>
}) {
  const { erro, salvo } = await searchParams
  const { sb, membro } = await exigirMembro()
  if (membro.papel !== 'dono') redirect('/painel')

  const [{ data: empresa }, { data: conta }] = await Promise.all([
    sb
      .from('empresas')
      .select('vagas_por_periodo, link_avaliacao_google, mostrar_valores_tv, resumo_diario, resumo_telefone, tecnico_ve_valores, orcamento_pela_equipe, conhecimento, telefone')
      .eq('id', membro.empresa_id)
      .single<Empresa>(),
    supabaseAdmin()
      .from('whatsapp_contas')
      .select('phone_number_id, waba_id, status')
      .eq('empresa_id', membro.empresa_id)
      .maybeSingle<{ phone_number_id: string; waba_id: string; status: string }>(),
  ])

  const c = lerConhecimento(empresa?.conhecimento)
  const numero = conta ? await numeroDoWhatsapp(conta.phone_number_id) : null
  const { data: pedidoMaisRecente } = conta
    ? { data: null }
    : await supabaseAdmin()
        .from('auditoria')
        .select('criado_em, dados')
        .eq('empresa_id', membro.empresa_id)
        .eq('acao', 'whatsapp_pedido')
        .order('criado_em', { ascending: false })
        .limit(1)
        .maybeSingle<{ criado_em: string; dados: { telefone?: string } | null }>()
  // Depois de desconectar, o pedido antigo não vale mais: o dono pode pedir de novo.
  const { data: desconexao } = pedidoMaisRecente
    ? await supabaseAdmin()
        .from('auditoria')
        .select('criado_em')
        .eq('empresa_id', membro.empresa_id)
        .eq('acao', 'whatsapp_desconectado')
        .gt('criado_em', pedidoMaisRecente.criado_em)
        .limit(1)
        .maybeSingle<{ criado_em: string }>()
    : { data: null }
  const pedido = desconexao ? null : pedidoMaisRecente
  const formularioPedido = (rotulo: string, valor: string) => (
    <form className="formulario" action={pedirConexaoWhatsapp}>
      <label className="campo">
        <span>Número do WhatsApp que a Laura vai atender</span>
        <input name="telefone" type="tel" inputMode="tel" autoComplete="tel" required defaultValue={valor} />
        <small>Com DDD, por exemplo 71 99999-0000.</small>
      </label>
      <button className="botao">{rotulo}</button>
    </form>
  )

  return (
    <div className="estreito sem-topo largura-media">
      <h1>Configurações</h1>
      <p className="apoio">Agenda, WhatsApp e avaliações.</p>

      {erro && (
        <p className="aviso aviso-erro" role="alert">
          {erro}
        </p>
      )}
      {salvo === '1' && <p className="aviso aviso-certo" role="status">Configurações salvas.</p>}
      {salvo === 'pedido' && (
        <p className="aviso aviso-certo" role="status">Pedido recebido. Nossa equipe conecta o seu WhatsApp e avisa você.</p>
      )}
      {salvo === 'desconectado' && (
        <p className="aviso aviso-certo" role="status">WhatsApp desconectado. A Laura parou de responder; o WhatsApp do seu celular segue normal.</p>
      )}

      <p className="aviso">
        O que a Laura responde (valor da visita, serviços, preços, bairros, perguntas frequentes) fica em{' '}
        <a href="/painel/laura">Treinar a Laura</a>.
      </p>

      <form className="formulario" action={salvarConfiguracoes}>
        <h2 className="secao">Agenda</h2>
        <label className="campo">
          <span>Visitas por período, por pessoa em campo</span>
          <input name="vagas" type="number" min={1} max={20} required defaultValue={empresa?.vagas_por_periodo ?? 3} />
          <small>Com 3 e duas pessoas em campo, a agenda abre 6 vagas de manhã e 6 à tarde.</small>
        </label>
        <fieldset className="opcoes">
          <legend>Dias que a empresa atende, além de segunda a sexta</legend>
          <label>
            <input type="checkbox" name="sabado" defaultChecked={c.sabado !== false} /> Sábado
          </label>
          <label>
            <input type="checkbox" name="domingo" defaultChecked={c.domingo === true} /> Domingo
          </label>
        </fieldset>

        <h2 className="secao">Avaliações e tela da empresa</h2>
        <label className="campo">
          <span>Link para avaliar a empresa no Google</span>
          <input name="link_google" type="url" maxLength={300} defaultValue={empresa?.link_avaliacao_google ?? ''} />
          <small>Vai para os clientes que dão nota 9 ou 10 na pesquisa.</small>
        </label>
        <label className="marcar">
          <input type="checkbox" name="mostrar_valores_tv" defaultChecked={empresa?.mostrar_valores_tv === true} /> Mostrar valores
          em reais no painel de indicadores
        </label>

        <h2 className="secao">Quem passa o orçamento</h2>
        <label className="marcar">
          <input type="checkbox" name="orcamento_pela_equipe" defaultChecked={empresa?.orcamento_pela_equipe === true} /> A assistência
          passa o orçamento e libera o serviço
        </label>
        <p className="fraco">
          Ligado, o técnico só informa o defeito e as peças. Você define o valor em Orçamentos, o cliente aprova pelo WhatsApp e o
          técnico recebe a liberação. Desligado, o próprio técnico informa o valor ao finalizar. O
          aviso de diagnóstico pronto vai para o WhatsApp do resumo do dia, mais abaixo.
        </p>

        <h2 className="secao">O que o técnico vê</h2>
        <label className="marcar">
          <input type="checkbox" name="tecnico_ve_valores" defaultChecked={empresa?.tecnico_ve_valores === true} /> Mostrar para os
          técnicos quanto eles fizeram em serviços no mês
        </label>
        <p className="fraco">
          Desligado, o técnico vê só quantas visitas e consertos fez. Útil para quem trabalha com comissão; deixe desligado se
          preferir que a equipe não veja o faturamento.
        </p>

        <h2 className="secao">Pix para receber dos clientes</h2>
        <label className="campo">
          <span>Chave Pix</span>
          <input name="pix_chave" maxLength={120} defaultValue={c.pix_chave ?? ''} />
          <small>
            Quando o técnico finaliza a visita com o valor, a cobrança com esta chave pode ir direto para o WhatsApp do cliente. A
            Laura também passa a chave quando o cliente pergunta como pagar.
          </small>
        </label>
        <label className="campo">
          <span>Nome que aparece no Pix</span>
          <input name="pix_nome" maxLength={120} defaultValue={c.pix_nome ?? ''} />
          <small>Para o cliente conferir antes de pagar.</small>
        </label>

        <h2 className="secao">Resumo do dia no seu WhatsApp</h2>
        <label className="marcar">
          <input type="checkbox" name="resumo_diario" defaultChecked={empresa?.resumo_diario !== false} /> Receber às 19h o que a
          Laura fez no dia e como está a agenda de amanhã
        </label>
        <label className="campo">
          <span>WhatsApp que recebe o resumo</span>
          <input name="resumo_telefone" inputMode="tel" maxLength={20} defaultValue={empresa?.resumo_telefone ?? ''} />
          <small>Com DDD. Se ficar vazio, vai para o telefone do dono cadastrado em Equipe. Precisa ser diferente do número da empresa.</small>
        </label>

        <button className="botao">Salvar configurações</button>
      </form>

      <section className="painel bloco-config">
        <h2 className="secao">WhatsApp da empresa</h2>
        {conta ? (
          <>
            <p>
              <span className="etiqueta">Conectado</span> {numero ?? 'Número da empresa'}.{' '}
              {conta.status === 'ativa' ? 'A Laura está respondendo.' : 'A Laura está pausada e não responde ninguém.'}
            </p>
            <form action={pausarWhatsapp}>
              <input type="hidden" name="acao" value={conta.status === 'ativa' ? 'pausar' : 'ativar'} />
              <button className="botao botao-claro">
                {conta.status === 'ativa' ? 'Pausar a Laura' : 'Voltar a responder'}
              </button>
            </form>
            <details className="detalhe">
              <summary>Desconectar o WhatsApp</summary>
              <p className="fraco">
                A Laura para de responder nesse número e as mensagens dos clientes ficam sem resposta automática.
              </p>
              <form action={desconectarWhatsapp}>
                <button className="botao botao-claro">Sim, desconectar</button>
              </form>
            </details>
          </>
        ) : pedido ? (
          <>
            <p className="apoio">
              Pedido recebido em {new Date(pedido.criado_em).toLocaleDateString('pt-BR')}
              {pedido.dados?.telefone ? ` para o número ${telefoneLegivel(pedido.dados.telefone)}` : ''}. Nossa equipe fala
              com você para conectar e avisa quando a Laura começar a responder.
            </p>
            <details className="detalhe">
              <summary>Corrigir o número</summary>
              {formularioPedido('Salvar o número', pedido.dados?.telefone ? telefoneLegivel(pedido.dados.telefone) : '')}
            </details>
          </>
        ) : (
          <>
            <p className="apoio">
              Conecte o WhatsApp da empresa para a Laura atender seus clientes. Nossa equipe fala com você antes de ligar.
            </p>
            {formularioPedido('Conectar WhatsApp', empresa?.telefone ? telefoneLegivel(empresa.telefone) : '')}
          </>
        )}
      </section>
    </div>
  )
}

export const dynamic = 'force-dynamic'
