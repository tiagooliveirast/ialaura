import type { Metadata } from 'next'
import Link from 'next/link'
import { hojeEm } from '@ialaura/shared'
import { exigirMembro } from '@/lib/sessao'
import type { Tecnico } from '@/lib/tecnicos'
import { FormularioVisita } from './FormularioVisita'

export const metadata: Metadata = { title: 'Marcar visita' }

export default async function Novo() {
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

      <FormularioVisita tecnicos={tecnicos} padrao={padrao} hoje={hoje} />
    </div>
  )
}

export const dynamic = 'force-dynamic'
