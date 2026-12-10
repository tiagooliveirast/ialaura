import { describe, expect, it } from 'vitest'
import { eMensagemDaMeta } from './filtros'

describe('eMensagemDaMeta', () => {
  it('reconhece o aviso automático da Meta', () => {
    expect(eMensagemDaMeta('16465894168', [{ profile: { name: 'WhatsApp Business' } }])).toBe(true)
    expect(eMensagemDaMeta('19999999999', [{ profile: { name: 'WhatsApp Business' } }])).toBe(true)
  })
  it('não confunde cliente de verdade', () => {
    expect(eMensagemDaMeta('5571986200412', [{ profile: { name: 'Tiago Oliveira' } }])).toBe(false)
    // cliente brasileiro que salvou o próprio nome como "WhatsApp" continua sendo atendido
    expect(eMensagemDaMeta('5571999990000', [{ profile: { name: 'WhatsApp' } }])).toBe(false)
    expect(eMensagemDaMeta(undefined, undefined)).toBe(false)
  })
})
