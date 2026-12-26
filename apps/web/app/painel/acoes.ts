'use server'

import { atendeAparelho, nomesDosAparelhos } from '@/lib/tecnicos'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { novoAtendimento, ROTULO_APARELHO, STATUS_ATENDIMENTO, type StatusAtendimento } from '@ialaura/shared'
import { comErro, exigirMembro } from '@/lib/sessao'

function vazioVira(v: FormDataEntryValue | null): string | undefined {
  const t = String(v ?? '').trim()
  return t === '' ? undefined : t
}

/** O técnico é desta empresa, vai a campo e atende este aparelho? Null = pode. */
async function recusaTecnico(
  sb: Awaited<ReturnType<typeof exigirMembro>>['sb'],
  empresaId: string,
  tecnicoId: string,
  aparelho: string | null | undefined,
): Promise<string | null> {
  const { data: t } = await sb
    .from('membros')
    .select('nome, aparelhos')
    .eq('id', tecnicoId)
    .eq('empresa_id', empresaId)
    .eq('ativo', true)
    .eq('atende', true)
    .maybeSingle<{ nome: string; aparelhos: string[] }>()
  if (!t) return 'Este técnico não está mais disponível. Escolha outro.'
  if (!atendeAparelho(t, aparelho)) return `${t.nome} atende só: ${nomesDosAparelhos(t.aparelhos)}. Escolha outro técnico.`
  return null
}

export type EstadoVisita = { erro: string; valores: Record<string, string>; vez: number }

/** Marca a visita. Com erro, devolve o que foi digitado: ninguém preenche tudo de novo. */
export async function criarAtendimento(antes: EstadoVisita, form: FormData): Promise<EstadoVisita> {
  const falhou = (erro: string): EstadoVisita => ({
    erro,
    valores: Object.fromEntries([...form.entries()].filter((x): x is [string, string] => typeof x[1] === 'string')),
    vez: antes.vez + 1,
  })
  const { sb, membro } = await exigirMembro()

  const lido = novoAtendimento.safeParse({
    nome: form.get('nome'),
    telefone: form.get('telefone'),
    endereco: form.get('endereco'),
    bairro: vazioVira(form.get('bairro')),
    descricao: vazioVira(form.get('descricao')),
    data: form.get('data'),
    periodo: form.get('periodo'),
    aparelho: vazioVira(form.get('aparelho')),
    canal: vazioVira(form.get('canal')),
    tecnico: vazioVira(form.get('tecnico')),
  })
  if (!lido.success) {
    return falhou(lido.error.issues[0]?.message ?? 'Confira os dados informados.')
  }
  const d = lido.data
  if (d.tecnico) {
    const recusa = await recusaTecnico(sb, membro.empresa_id, d.tecnico, d.aparelho)
    if (recusa) return falhou(recusa)
  }

  // Mesmo telefone = mesmo cliente. Atualiza nome e endereço com o que foi informado agora.
  const { data: cliente, error: erroCliente } = await sb
    .from('clientes')
    .upsert(
      {
        empresa_id: membro.empresa_id,
        nome: d.nome,
        telefone: d.telefone,
        endereco: d.endereco,
        bairro: d.bairro ?? null,
      },
      { onConflict: 'empresa_id,telefone' },
    )
    .select('id')
    .single<{ id: string }>()
  if (erroCliente || !cliente) {
    return falhou(`Não foi possível salvar o cliente: ${erroCliente?.message ?? 'sem resposta do banco'}`)
  }

  const { error } = await sb.from('atendimentos').insert({
    empresa_id: membro.empresa_id,
    cliente_id: cliente.id,
    data: d.data,
    periodo: d.periodo,
    // O aparelho vai também no texto: é o que o técnico lê na agenda dele.
    descricao: [d.aparelho && ROTULO_APARELHO[d.aparelho], d.descricao].filter(Boolean).join(': ') || null,
    aparelho: d.aparelho ?? null,
    canal: d.canal ?? null,
    origem: 'painel',
    tecnico_id: d.tecnico ?? null,
  })
  if (error) return falhou(`Não foi possível marcar a visita: ${error.message}`)

  revalidatePath('/painel/atendimentos')
  revalidatePath('/painel')
  redirect('/painel/atendimentos')
}

export async function mudarStatus(form: FormData) {
  const { sb, membro } = await exigirMembro()
  const id = String(form.get('id') ?? '')
  const status = String(form.get('status') ?? '') as StatusAtendimento
  if (!id || !STATUS_ATENDIMENTO.includes(status)) {
    redirect(comErro('/painel/atendimentos', 'Status inválido. Atualize a página e tente de novo.'))
  }

  const tecnico = String(form.get('tecnico') ?? '')
  const mudanca: { status: StatusAtendimento; tecnico_id?: string | null } = { status }
  if (form.has('tecnico')) mudanca.tecnico_id = tecnico === '' ? null : tecnico
  if (tecnico) {
    const { data: v } = await sb
      .from('atendimentos')
      .select('tecnico_id, aparelho')
      .eq('id', id)
      .maybeSingle<{ tecnico_id: string | null; aparelho: string | null }>()
    // Só confere quando troca de pessoa: visita antiga de quem saiu da equipe continua editável.
    if (v?.tecnico_id !== tecnico) {
      const recusa = await recusaTecnico(sb, membro.empresa_id, tecnico, v?.aparelho)
      if (recusa) redirect(comErro('/painel/atendimentos', recusa))
    }
  }

  // RLS garante que só altera atendimento da própria empresa.
  const { error } = await sb.from('atendimentos').update(mudanca).eq('id', id)
  if (error) redirect(comErro('/painel/atendimentos', `Não foi possível mudar o status: ${error.message}`))
  revalidatePath('/painel/atendimentos')
  revalidatePath('/painel')
}
