'use client'

import { useFormStatus } from 'react-dom'

/** Botão de formulário que trava enquanto envia, para o toque duplo não repetir a ação. */
export function BotaoEnviar({ children, claro, enviando = 'Enviando…' }: { children: React.ReactNode; claro?: boolean; enviando?: string }) {
  const { pending } = useFormStatus()
  return (
    <button className={claro ? 'botao botao-claro' : 'botao'} disabled={pending}>
      {pending ? enviando : children}
    </button>
  )
}
