import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { inicioDoPeriodo, PERIODOS_ADMIN, type Metricas } from '@/lib/metricas'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { essenciaisQueFaltam, lerConhecimento } from '@/lib/laura/conhecimento'
import { situacaoModelos, type SituacaoModelo } from '@/lib/laura/modelos'
import { numeroDoWhatsapp } from '@/lib/whatsapp'
import { contaDaPlataforma, telefoneLegivel } from '@/lib/laura/avisos-plataforma'
import { PassoAPasso } from './PassoAPasso'
import { exigirAdmin } from '../../acoes'
import { ligarWhatsappAdmin, recadastrarModelosAdmin } from '../../whatsapp'
import { BlocosMetricas } from '../../Metricas'
import '../../admin.css'

export const metadata: Metadata = { title: 'Empresa · Admin', robots: { index: false } }
export const dynamic = 'force-dynamic'

/** Estudo de caso de uma empresa: os números dela para virar depoimento e prova social. */
export default async function EmpresaAdmin({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ periodo?: string; erro?: string; salvo?: string }>
}) {
  await exigirAdmin()
  const { id } = await params
  const { periodo, erro, salvo } = await searchParams
  const { inicio, dias, chave } = inicioDoPeriodo(periodo)
  const sb = supabaseAdmin()

  const { data: empresa } = await sb.from('empresas').select('id, nome, cidade, uf, slug, criado_em, valor_visita_centavos, conhecimento').eq('id', id).maybeSingle()
  if (!empresa) notFound()
  const [{ data: m }, { data: conta }, { data: pedido }, { count: nServicos }, { count: nAreas }] = await Promise.all([
    sb.rpc('metricas', { p_inicio: inicio, p_empresa: id }),
    sb
      .from('whatsapp_contas')
      .select('phone_number_id, waba_id, status')
      .eq('empresa_id', id)
      .maybeSingle<{ phone_number_id: string; waba_id: string; status: string }>(),
    sb
      .from('auditoria')
      .select('criado_em, dados')
      .eq('empresa_id', id)
      .eq('acao', 'whatsapp_pedido')
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle<{ criado_em: string; dados: { telefone?: string } | null }>(),
    sb.from('servicos').select('id', { count: 'exact', head: true }).eq('empresa_id', id).eq('ativo', true),
    sb.from('areas_atendimento').select('id', { count: 'exact', head: true }).eq('empresa_id', id),
  ])
  const plataforma = conta ? null : await contaDaPlataforma()
  let numero: string | null = null
  let modelos: SituacaoModelo[] | null = null
  let erroModelos: string | null = null
  if (conta) {
    numero = await numeroDoWhatsapp(conta.phone_number_id)
    try {
      modelos = await situacaoModelos(conta.waba_id)
    } catch (e) {
      erroModelos = e instanceof Error ? e.message : 'Não foi possível consultar a Meta.'
    }
  }

  return (
    <main className="largo admin">
      <p>
        <Link href={`/admin?periodo=${chave}`} className="voltar">
          Voltar para o admin
        </Link>
      </p>
      <div className="cabecalho">
        <div>
          <h1>{empresa.nome}</h1>
          <p className="apoio">
            {[empresa.cidade, empresa.uf].filter(Boolean).join(' - ') || 'Sem cidade'} · cliente desde{' '}
            {new Date(empresa.criado_em).toLocaleDateString('pt-BR')} · <Link href={`/a/${empresa.slug}`}>ver site</Link>
          </p>
        </div>
        <nav className="filtros filtros-admin" aria-label="Período">
          {PERIODOS_ADMIN.map(([k, rotulo]) => (
            <Link key={k} href={`/admin/empresa/${id}?periodo=${k}`} aria-current={k === chave ? 'page' : undefined}>
              {rotulo}
            </Link>
          ))}
        </nav>
      </div>
      {erro && <p className="aviso aviso-erro" role="alert">{erro}</p>}
      {salvo === 'whatsapp' && <p className="aviso aviso-certo" role="status">Número ligado. Os modelos de mensagem estão sendo enviados para a Meta.</p>}
      {salvo === 'modelos' && <p className="aviso aviso-certo" role="status">Modelos enviados para a Meta.</p>}

      <section className="secao-admin">
        <h2>Treinamento</h2>
        {(() => {
          const faltam = empresa
            ? essenciaisQueFaltam(
                lerConhecimento(empresa.conhecimento),
                empresa.valor_visita_centavos != null,
                (nServicos ?? 0) > 0,
                (nAreas ?? 0) > 0,
              )
            : []
          return faltam.length ? (
            <p className="aviso">A Laura ainda não sabe: {faltam.join(', ')}.</p>
          ) : (
            <p className="fraco">O essencial está preenchido.</p>
          )
        })()}
      </section>

      <section className="secao-admin">
        <h2>WhatsApp</h2>
        {conta ? (
          <p>
            Ligado: {numero ?? 'número sem resposta da Meta'} · número <span className="numero">{conta.phone_number_id}</span> · conta{' '}
            <span className="numero">{conta.waba_id}</span> · {conta.status === 'ativa' ? 'respondendo' : 'pausada pelo dono'}
          </p>
        ) : pedido ? (
          <p className="aviso">
            O dono pediu para conectar
            {pedido.dados?.telefone ? (
              <>
                {' '}o número <strong className="numero">{telefoneLegivel(pedido.dados.telefone)}</strong>
              </>
            ) : null}{' '}
            em {new Date(pedido.criado_em).toLocaleString('pt-BR')}.
          </p>
        ) : (
          <p className="fraco">Sem número ligado e sem pedido.</p>
        )}
        {!conta && <PassoAPasso telefone={pedido?.dados?.telefone ?? null} waba={plataforma?.waba_id ?? null} />}
        {conta && (
          <>
            <h3>Modelos na Meta</h3>
            {erroModelos ? (
              <p className="aviso aviso-erro">{erroModelos}</p>
            ) : (
              <ul>
                {(modelos ?? []).map((x) => (
                  <li key={x.nome}>
                    <span className="numero">{x.nome}</span> · {x.status}
                  </li>
                ))}
              </ul>
            )}
            <form action={recadastrarModelosAdmin}>
              <input type="hidden" name="empresa" value={id} />
              <button className="botao botao-claro">Cadastrar modelos que faltam</button>
            </form>
          </>
        )}
        <details className="detalhe" open={!conta && !!pedido}>
          <summary>{conta ? 'Trocar o número' : 'Ligar um número'}</summary>
          <form className="formulario" action={ligarWhatsappAdmin}>
            <input type="hidden" name="empresa" value={id} />
            <label className="campo">
              <span>ID do número de telefone</span>
              <input name="phone_number_id" inputMode="numeric" required defaultValue={conta?.phone_number_id ?? ''} />
            </label>
            <label className="campo">
              <span>ID da conta do WhatsApp Business</span>
              <input name="waba_id" inputMode="numeric" required defaultValue={conta?.waba_id ?? plataforma?.waba_id ?? ''} />
            </label>
            <button className="botao">Ligar este número</button>
          </form>
        </details>
      </section>

      {m ? (
        <BlocosMetricas m={m as Metricas} dias={dias} sujeito={`Na ${empresa.nome}, a Laura`} />
      ) : (
        <p className="aviso aviso-erro">Não foi possível calcular os números desta empresa.</p>
      )}
      <p className="fraco" style={{ marginTop: 24 }}>
        Antes de usar o nome da empresa em público, peça autorização ao dono.
      </p>
    </main>
  )
}
