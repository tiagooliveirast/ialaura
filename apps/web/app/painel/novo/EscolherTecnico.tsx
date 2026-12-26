'use client'

import { useState } from 'react'
import { APARELHOS, ROTULO_APARELHO } from '@ialaura/shared'
import { atendeAparelho, rotuloTecnico, type Tecnico } from '@/lib/tecnicos'

/** Aparelho e técnico andam juntos: quem não atende o aparelho escolhido some da lista. */
export function EscolherTecnico({
  tecnicos,
  padrao,
  aparelhoInicial,
}: {
  tecnicos: Tecnico[]
  padrao: string
  aparelhoInicial: string
}) {
  const [aparelho, setAparelho] = useState(aparelhoInicial)
  const [tecnico, setTecnico] = useState(padrao)
  const servem = tecnicos.filter((t) => atendeAparelho(t, aparelho))

  function trocarAparelho(novo: string) {
    setAparelho(novo)
    const atual = tecnicos.find((t) => t.id === tecnico)
    if (atual && !atendeAparelho(atual, novo)) setTecnico('')
  }

  return (
    <>
      <label className="campo">
        <span>Aparelho</span>
        <select name="aparelho" value={aparelho} onChange={(e) => trocarAparelho(e.target.value)}>
          <option value="">Não informado</option>
          {APARELHOS.map((a) => (
            <option key={a} value={a}>
              {ROTULO_APARELHO[a]}
            </option>
          ))}
        </select>
      </label>
      <label className="campo">
        <span>Quem vai</span>
        <select name="tecnico" value={tecnico} onChange={(e) => setTecnico(e.target.value)}>
          <option value="">Decidir depois</option>
          {servem.map((t) => (
            <option key={t.id} value={t.id}>
              {rotuloTecnico(t)}
            </option>
          ))}
        </select>
        {servem.length < tecnicos.length && <small>Mostrando só quem atende este aparelho.</small>}
      </label>
    </>
  )
}
