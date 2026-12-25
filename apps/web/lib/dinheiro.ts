/** Lê "350", "1.250,00", "R$ 99,90" e devolve centavos. Vazio = null. */
export function lerReais(v: FormDataEntryValue | null): number | null | 'invalido' {
  let t = String(v ?? '').replace(/[R$\s]/g, '')
  if (!t) return null
  // "350.50" (ponto decimal) x "1.250" (milhar) x "1.250,00"
  t = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d+\.\d{1,2}$/.test(t) ? t : t.replace(/\./g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return 'invalido'
  const n = Number(t)
  return n > 100000 ? 'invalido' : Math.round(n * 100)
}
