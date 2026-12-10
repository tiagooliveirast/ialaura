import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => { throw new Error('não deveria ir ao banco') } }))

import { avisarPedidoConexao, telefoneLegivel } from './avisos-plataforma'

describe('telefoneLegivel', () => {
  it('formata celular e fixo', () => {
    expect(telefoneLegivel('5571999448569')).toBe('(71) 99944-8569')
    expect(telefoneLegivel('557133334444')).toBe('(71) 3333-4444')
  })
  it('devolve o que veio quando não é número brasileiro', () => {
    expect(telefoneLegivel('16465894168')).toBe('16465894168')
  })
})

describe('avisarPedidoConexao', () => {
  const conta = async () => ({ phone_number_id: '111', waba_id: '222' })

  it('manda o modelo de aviso para o telefone cadastrado, saindo da conta da plataforma', async () => {
    const enviar = vi.fn(async () => 'wamid')
    const r = await avisarPedidoConexao('Assistência X', '5571988887777', { telefone: async () => '5571900001111', conta, enviar })
    expect(r).toEqual({ enviado: true })
    expect(enviar).toHaveBeenCalledWith('111', '5571900001111', 'laura_aviso_pedido_conexao', ['Assistência X', '(71) 98888-7777'])
  })

  it('não manda nada sem telefone de aviso', async () => {
    const enviar = vi.fn()
    const r = await avisarPedidoConexao('X', '5571988887777', { telefone: async () => null, conta, enviar })
    expect(r.enviado).toBe(false)
    expect(enviar).not.toHaveBeenCalled()
  })

  it('não manda nada sem conta da plataforma', async () => {
    const enviar = vi.fn()
    const r = await avisarPedidoConexao('X', '5571988887777', { telefone: async () => '5571900001111', conta: async () => null, enviar })
    expect(r.enviado).toBe(false)
    expect(enviar).not.toHaveBeenCalled()
  })

  it('nunca lança erro: devolve o motivo', async () => {
    const enviar = vi.fn(async () => {
      throw new Error('WhatsApp recusou o modelo')
    })
    const r = await avisarPedidoConexao('X', '5571988887777', { telefone: async () => '5571900001111', conta, enviar })
    expect(r).toEqual({ enviado: false, motivo: 'WhatsApp recusou o modelo' })
  })

  it('não deixa nome vazio ir para a Meta', async () => {
    const enviar = vi.fn(async () => 'wamid')
    await avisarPedidoConexao('', '5571988887777', { telefone: async () => '5571900001111', conta, enviar })
    expect(enviar.mock.calls[0][3][0]).toBe('sem nome')
  })
})
