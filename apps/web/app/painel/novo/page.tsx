import type { Metadata } from 'next'
import Link from 'next/link'
import { CANAIS, hojeEm, PERIODOS, ROTULO_CANAL, ROTULO_PERIODO } from '@ialaura/shared'
import { exigirMembro } from '@/lib/sessao'
import type { Tecnico } from '@/lib/tecnicos'
import { criarAtendimento } from '../acoes'
import { EscolherTecnico } from './EscolherTecnico'

export const metadata: Metadata = { title: 'Marcar visita' }

export default async function Novo({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams
  const { sb, empresa } = await exigirMembro()
  const hoje = hojeEm(empresa.fuso)
  const { data } = await sb
    .from('membros')
    .select('id, nome, parceiro, aparelhos, telefone')
    .eq('empresa_id', empresa.id)
    .eq('ativo', true)
    .eq('atende', true)
    .order('nome')
  const tecnicos = (data ?? []) as Tecnico[]
  // Só uma pessoa da casa: já vem escolhida. Parceiro só entra quando alguém escolhe.
  const daCasa = tecnicos.filter((t) => !t.parceiro)
  const padrao = daCasa.length === 1 ? daCasa[0]!.id : ''

  return (
    <div className="estreito sem-topo">
      <p>
        <Link href="/painel/atendimentos" className="voltar">
          Voltar para atendimentos
        </Link>
      </p>
      <h1>Marcar visita</h1>
      <p className="apoio">Para o serviço que não passou pela Laura: Instagram, telefone, indicação ou parceiro.</p>

      {erro && (
        <p className="aviso aviso-erro" role="alert">
          {erro}
        </p>
      )}

      <form className="formulario" action={criarAtendimento}>
        <label className="campo">
          <span>Nome do cliente</span>
          <input name="nome" required maxLength={120} autoComplete="off" />
        </label>
        <label className="campo">
          <span>WhatsApp do cliente, com DDD</span>
          <input name="telefone" type="tel" inputMode="tel" required autoComplete="off" />
        </label>
        <label className="campo">
          <span>Endereço (rua e número)</span>
          <input name="endereco" required maxLength={240} autoComplete="off" />
        </label>
        <label className="campo">
          <span>Bairro</span>
          <input name="bairro" maxLength={80} autoComplete="off" />
        </label>
        <div className="dupla">
          <label className="campo">
            <span>Dia</span>
            <input name="data" type="date" required min={hoje} defaultValue={hoje} />
          </label>
          <label className="campo">
            <span>Período</span>
            <select name="periodo" required defaultValue={PERIODOS[0]}>
              {PERIODOS.map((p) => (
                <option key={p} value={p}>
                  {ROTULO_PERIODO[p]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <EscolherTecnico tecnicos={tecnicos} padrao={padrao} />
        <label className="campo">
          <span>O que o cliente relatou</span>
          <textarea name="descricao" rows={3} maxLength={900} />
        </label>
        <label className="campo">
          <span>De onde veio o cliente</span>
          <select name="canal" defaultValue="">
            <option value="">Não informado</option>
            {CANAIS.map((c) => (
              <option key={c} value={c}>
                {ROTULO_CANAL[c]}
              </option>
            ))}
          </select>
        </label>
        <button className="botao">Marcar visita</button>
      </form>
    </div>
  )
}

export const dynamic = 'force-dynamic'
