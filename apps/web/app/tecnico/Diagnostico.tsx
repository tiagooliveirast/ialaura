'use client'

import { useState } from 'react'
import { enviarDiagnostico, encerrarVisita } from './acoes'

export type Aprovacao = { aprovacao: string | null; diagnostico: string | null; pecas: string | null }

/** Modo em que a assistência passa o orçamento: o técnico informa o defeito e espera a liberação. */
export function Diagnostico({ id, atual }: { id: string; atual: Aprovacao }) {
  const [enviando, setEnviando] = useState(false)
  const [corrigindo, setCorrigindo] = useState(false)
  const travar = (e: React.FormEvent) => {
    if (enviando) return e.preventDefault()
    setEnviando(true)
  }

  if (atual.aprovacao === 'aprovado' || atual.aprovacao === 'recusado') {
    const aprovado = atual.aprovacao === 'aprovado'
    return (
      <form action={encerrarVisita} className="finalizar" onSubmit={travar}>
        <input type="hidden" name="id" value={id} />
        <p className="finalizar-titulo" role="status">
          {aprovado ? 'Serviço aprovado. Pode fazer.' : 'Cliente não aprovou. Não faça o serviço.'}
        </p>
        {atual.diagnostico && <p className="fraco">{[atual.diagnostico, atual.pecas && `Peças: ${atual.pecas}`].filter(Boolean).join('. ')}</p>}
        <button className="botao" disabled={enviando}>
          {enviando ? 'Enviando…' : aprovado ? 'Serviço feito e testado' : 'Encerrar a visita'}
        </button>
      </form>
    )
  }

  if (atual.aprovacao && !corrigindo) {
    return (
      <div className="finalizar">
        <p className="finalizar-titulo" role="status">
          {atual.aprovacao === 'enviado' ? 'Orçamento com o cliente. Espere a resposta.' : 'Diagnóstico enviado. Espere a assistência liberar.'}
        </p>
        <p className="fraco">{[atual.diagnostico, atual.pecas && `Peças: ${atual.pecas}`].filter(Boolean).join('. ')}</p>
        <div className="visita-acoes">
          <a className="botao botao-claro" href="/tecnico">
            Ver se já liberou
          </a>
          {atual.aprovacao === 'diagnostico' && (
            <button type="button" className="botao botao-claro" onClick={() => setCorrigindo(true)}>
              Corrigir
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <form action={enviarDiagnostico} className="finalizar" onSubmit={travar}>
      <input type="hidden" name="id" value={id} />
      <p className="finalizar-titulo">O que você encontrou?</p>
      <label className="campo">
        <span>Defeito e serviço necessário</span>
        <textarea name="defeito" rows={3} maxLength={1000} required minLength={3} defaultValue={atual.diagnostico ?? ''} />
      </label>
      <label className="campo">
        <span>Peças (se precisar)</span>
        <textarea name="pecas" rows={2} maxLength={1000} defaultValue={atual.pecas ?? ''} />
      </label>
      <p className="fraco">Não fale valor nem prazo ao cliente. A assistência passa o orçamento e libera o serviço por aqui.</p>
      <button className="botao" disabled={enviando}>
        {enviando ? 'Enviando…' : 'Enviar para a assistência'}
      </button>
    </form>
  )
}
