import type { Metadata } from 'next'
import Link from 'next/link'
import type { ResultadoTeste } from '@/lib/laura/teste-agendamento'
import { SLUG_TESTE } from '@/lib/laura/teste-constantes'
import { BotaoEnviar, BotaoRodar } from './BotaoRodar'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { exigirAdmin } from '../acoes'
import { enviarModeloDeTeste, rodarTesteAgendamento } from './acoes'
import '../admin.css'

export const metadata: Metadata = { title: 'Teste do agendamento · Admin', robots: { index: false } }
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Roda uma conversa de mentira com a Laura (marca, remarca e desmarca) numa empresa de teste. */
export default async function TesteAgendamento({ searchParams }: { searchParams: Promise<{ resultado?: string; envio?: string }> }) {
  await exigirAdmin()
  const { resultado, envio } = await searchParams
  const sb = supabaseAdmin()
  const { data: empresa } = await sb.from('empresas').select('id').eq('slug', SLUG_TESTE).maybeSingle<{ id: string }>()
  const { data: execucoes } = empresa
    ? await sb
        .from('auditoria')
        .select('criado_em, dados')
        .eq('empresa_id', empresa.id)
        .eq('acao', 'teste_agendamento')
        .order('criado_em', { ascending: false })
        .limit(5)
    : { data: [] }

  return (
    <main className="largo admin">
      <p>
        <Link href="/admin" className="voltar">
          Voltar para o admin
        </Link>
      </p>
      <h1>Teste do agendamento</h1>
      <p className="apoio">
        Um cliente de mentira conversa com a Laura de verdade: pede atendimento, marca a visita, recebe o pedido de
        confirmação da véspera, confirma, remarca e desmarca.
        Roda numa empresa de teste separada, não envia nada pelo WhatsApp e apaga a conversa no fim. Leva cerca de 1 minuto.
      </p>
      {resultado === 'ok' && <p className="aviso aviso-certo" role="status">Teste passou.</p>}
      {resultado === 'falhou' && <p className="aviso aviso-erro" role="alert">Teste falhou. Veja o passo com problema abaixo.</p>}
      <form action={rodarTesteAgendamento}>
        <BotaoRodar />
      </form>

      <section className="secao-admin">
        <h2>Envio de verdade pela Meta</h2>
        <p className="apoio">
          Manda o lembrete da véspera (modelo aprovado) pelo número da sua empresa para o telefone abaixo. Confirma que a
          Meta aceita mensagens iniciadas pela empresa (modelo aprovado e forma de pagamento na conta).
        </p>
        {envio && (
          <p
            className={envio.startsWith('Enviado') ? 'aviso aviso-certo' : 'aviso aviso-erro'}
            role={envio.startsWith('Enviado') ? 'status' : 'alert'}
          >
            {envio}
          </p>
        )}
        <form action={enviarModeloDeTeste} className="formulario">
          <label className="campo">
            <span>Seu telefone com DDD (use o seu número, não o de um cliente)</span>
            <input name="telefone" type="tel" inputMode="tel" autoComplete="tel" required />
          </label>
          <BotaoEnviar />
        </form>
      </section>

      <section className="secao-admin">
        <h2>Últimas execuções</h2>
        {(execucoes ?? []).length === 0 && <p className="fraco">Nenhuma execução ainda.</p>}
        {(execucoes ?? []).map((e) => {
          const r = e.dados as ResultadoTeste
          return (
            <details key={e.criado_em} className="detalhe teste-execucao">
              <summary>
                <span className={r.ok ? 'etiqueta' : 'etiqueta etiqueta-atencao'}>{r.ok ? 'Passou' : 'Falhou'}</span>{' '}
                {new Date(e.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Bahia' })} ·{' '}
                {Math.round(r.duracaoMs / 1000)}s
              </summary>
              <ul className="alertas">
                {r.passos.map((p) => (
                  <li key={p.nome}>
                    <strong>{p.ok ? 'OK' : 'FALHOU'}</strong> · {p.nome}
                    <br />
                    <span className="fraco">{p.detalhe}</span>
                  </li>
                ))}
              </ul>
              <h3>Conversa</h3>
              <ol className="teste-conversa">
                {r.conversa.map((f, i) => (
                  <li key={i}>
                    <strong>{f.autor === 'cliente' ? 'Cliente' : 'Laura'}:</strong> {f.texto}
                  </li>
                ))}
              </ol>
            </details>
          )
        })}
      </section>
    </main>
  )
}
