'use client'

import { useState } from 'react'
import { AtualizarSozinho } from '@/components/AtualizarSozinho'
import { BotaoEnviar } from '@/components/BotaoEnviar'
import { encerrarVisita, enviarDiagnostico } from './acoes'

export type Aprovacao = { aprovacao: string | null; diagnostico: string | null; pecas: string | null }

/** Modo em que a assistência passa o orçamento: o técnico informa o defeito e espera a liberação. */
export function Diagnostico({ id, atual }: { id: string; atual: Aprovacao }) {
  const [corrigindo, setCorrigindo] = useState(false)
  const resumo = [atual.diagnostico, atual.pecas && `Peças: ${atual.pecas}`].filter(Boolean).join('. ')

  if (atual.aprovacao === 'aprovado' || atual.aprovacao === 'recusado') {
    const aprovado = atual.aprovacao === 'aprovado'
    return (
      <form action={encerrarVisita} className="finalizar">
        <input type="hidden" name="id" value={id} />
        <p className="finalizar-titulo" role="status">
          {aprovado ? 'Serviço liberado. Pode fazer.' : 'Não faça o serviço. A assistência encerrou sem conserto.'}
        </p>
        {resumo && <p className="fraco">{resumo}</p>}
        {aprovado && <p className="fraco">Apareceu outro defeito? Pare e fale com a assistência antes de continuar.</p>}
        <BotaoEnviar>{aprovado ? 'Serviço feito e testado' : 'Encerrar a visita'}</BotaoEnviar>
      </form>
    )
  }

  if (atual.aprovacao && !corrigindo) {
    return (
      <div className="finalizar">
        <AtualizarSozinho segundos={30} />
        <p className="finalizar-titulo" role="status">
          {atual.aprovacao === 'enviado' ? 'Orçamento com o cliente. Espere a resposta.' : 'Diagnóstico enviado. Espere a assistência liberar.'}
        </p>
        <p className="fraco">{resumo}</p>
        <p className="fraco">Esta tela se atualiza sozinha.</p>
        {atual.aprovacao === 'diagnostico' && (
          <button type="button" className="botao botao-claro" onClick={() => setCorrigindo(true)}>
            Corrigir o diagnóstico
          </button>
        )}
      </div>
    )
  }

  return (
    <form
      action={async (form) => {
        await enviarDiagnostico(form)
        setCorrigindo(false)
      }}
      className="finalizar"
    >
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
      <BotaoEnviar>Enviar para a assistência</BotaoEnviar>
    </form>
  )
}
