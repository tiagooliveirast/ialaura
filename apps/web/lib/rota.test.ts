import { describe, expect, it } from 'vitest'
import { rotaDoDia, type Parada } from './rota'

const hoje = '2026-12-28'
const p = (x: Partial<Parada>): Parada => ({ data: hoje, status: 'agendado', endereco: 'Rua A, 1', bairro: null, cidade: 'Salvador', ...x })

describe('rotaDoDia', () => {
  it('sem visita hoje não tem rota', () => {
    expect(rotaDoDia([], hoje)).toBeNull()
    expect(rotaDoDia([p({ data: '2026-12-29' })], hoje)).toBeNull()
  })
  it('uma visita vira destino', () => {
    const r = rotaDoDia([p({})], hoje)!
    expect(r.paradas).toBe(1)
    expect(r.link).toContain(encodeURIComponent('Rua A, 1, Salvador'))
    expect(r.link).not.toContain('waypoints')
  })
  it('ignora finalizada, cancelada e sem endereço, e mantém a ordem', () => {
    const r = rotaDoDia(
      [p({}), p({ endereco: 'Rua B, 2' }), p({ status: 'finalizado' }), p({ status: 'cancelado' }), p({ endereco: null, cidade: null })],
      hoje,
    )!
    expect(r.paradas).toBe(2)
    expect(r.link).toContain(`destination=${encodeURIComponent('Rua B, 2, Salvador')}`)
    expect(r.link).toContain(`waypoints=${encodeURIComponent('Rua A, 1, Salvador')}`)
  })
})
