import { describe, expect, it } from 'vitest'
import { atendeAparelho, linkAvisarTecnico, rotuloTecnico } from './tecnicos'

describe('técnicos e parceiros', () => {
  it('parceiro de geladeira só serve para geladeira', () => {
    const p = { aparelhos: ['geladeira'] }
    expect(atendeAparelho(p, 'geladeira')).toBe(true)
    expect(atendeAparelho(p, 'lavadora')).toBe(false)
    expect(atendeAparelho(p, null)).toBe(true)
    expect(atendeAparelho({ aparelhos: [] }, 'lavadora')).toBe(true)
  })
  it('aviso pronto sem telefone do cliente', () => {
    const l = linkAvisarTecnico({ nome: 'João Silva', telefone: '5571999990000' }, { quando: 'hoje, manhã', bairro: 'Itapuã', descricao: 'Geladeira ou freezer: não gela' }, 'https://x.app')!
    expect(l.startsWith('https://wa.me/5571999990000?text=')).toBe(true)
    expect(decodeURIComponent(l)).toContain('Oi, João! Tem visita para você: hoje, manhã, em Itapuã.')
    expect(linkAvisarTecnico({ nome: 'Ana', telefone: null }, { quando: 'hoje', bairro: null, descricao: null }, '')).toBeNull()
    expect(rotuloTecnico({ nome: 'João', parceiro: true })).toBe('João (parceiro)')
  })
})
