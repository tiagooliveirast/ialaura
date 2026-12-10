'use client'

import { useFormStatus } from 'react-dom'

/** Um toque só: dois cliques seguidos não podem abrir duas assinaturas. */
export function BotaoAssinar({ rotulo }: { rotulo: string }) {
  const { pending } = useFormStatus()
  return (
    <button className="botao" disabled={pending} aria-busy={pending}>
      {pending ? 'Abrindo o Mercado Pago…' : rotulo}
    </button>
  )
}
