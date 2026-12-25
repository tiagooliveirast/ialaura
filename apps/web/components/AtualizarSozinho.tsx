'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** Recarrega os dados da tela de tempos em tempos, só com a tela aberta. O que a pessoa digitou continua lá. */
export function AtualizarSozinho({ segundos }: { segundos: number }) {
  const router = useRouter()
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, segundos * 1000)
    return () => clearInterval(t)
  }, [router, segundos])
  return null
}
