'use client'

import { useActionState } from 'react'
import { CANAIS, PERIODOS, ROTULO_CANAL, ROTULO_PERIODO } from '@ialaura/shared'
import type { Tecnico } from '@/lib/tecnicos'
import { criarAtendimento } from '../acoes'
import { EscolherTecnico } from './EscolherTecnico'

export function FormularioVisita({ tecnicos, padrao, hoje }: { tecnicos: Tecnico[]; padrao: string; hoje: string }) {
  const [estado, enviar, enviando] = useActionState(criarAtendimento, { erro: '', valores: {}, vez: 0 })
  const v = estado.valores

  return (
    <>
      {estado.erro && (
        <p className="aviso aviso-erro" role="alert">
          {estado.erro}
        </p>
      )}

      <form className="formulario" action={enviar} key={estado.vez}>
        <label className="campo">
          <span>Nome do cliente</span>
          <input name="nome" defaultValue={v.nome ?? ''} required maxLength={120} autoComplete="off" />
        </label>
        <label className="campo">
          <span>WhatsApp do cliente, com DDD</span>
          <input name="telefone" defaultValue={v.telefone ?? ''} type="tel" inputMode="tel" required autoComplete="off" />
        </label>
        <label className="campo">
          <span>Endereço (rua e número)</span>
          <input name="endereco" defaultValue={v.endereco ?? ''} required maxLength={240} autoComplete="off" />
        </label>
        <label className="campo">
          <span>Bairro</span>
          <input name="bairro" defaultValue={v.bairro ?? ''} maxLength={80} autoComplete="off" />
        </label>
        <div className="dupla">
          <label className="campo">
            <span>Dia</span>
            <input name="data" type="date" required min={hoje} defaultValue={v.data ?? hoje} />
          </label>
          <label className="campo">
            <span>Período</span>
            <select name="periodo" required defaultValue={v.periodo ?? PERIODOS[0]}>
              {PERIODOS.map((p) => (
                <option key={p} value={p}>
                  {ROTULO_PERIODO[p]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <EscolherTecnico tecnicos={tecnicos} padrao={v.tecnico ?? padrao} aparelhoInicial={v.aparelho ?? ''} />
        <label className="campo">
          <span>O que o cliente relatou</span>
          <textarea name="descricao" rows={3} maxLength={900} defaultValue={v.descricao ?? ''} />
        </label>
        <label className="campo">
          <span>De onde veio o cliente</span>
          <select name="canal" defaultValue={v.canal ?? ''}>
            <option value="">Não informado</option>
            {CANAIS.map((c) => (
              <option key={c} value={c}>
                {ROTULO_CANAL[c]}
              </option>
            ))}
          </select>
        </label>
        <button className="botao" disabled={enviando}>
          {enviando ? 'Marcando…' : 'Marcar visita'}
        </button>
      </form>
    </>
  )
}
