'use client'

import { useFormStatus } from 'react-dom'

/** Mostra que o teste está rodando (leva 1 a 2 minutos) e impede clicar de novo no meio. */
export function BotaoRodar() {
  const { pending } = useFormStatus()
  return (
    <button className="botao" disabled={pending} aria-busy={pending}>
      {pending ? 'Rodando o teste… (1 a 2 minutos)' : 'Rodar teste agora'}
    </button>
  )
}
