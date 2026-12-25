/** Domingo de Páscoa (algoritmo de Meeus/Butcher), em UTC. */
function pascoa(ano: number): Date {
  const a = ano % 19
  const b = Math.floor(ano / 100)
  const c = ano % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const soma = h + l - 7 * m + 114
  return new Date(Date.UTC(ano, Math.floor(soma / 31) - 1, (soma % 31) + 1))
}

const FIXOS = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'])

/** Feriado nacional? `data` em AAAA-MM-DD. Estaduais e municipais não entram. */
export function ehFeriadoNacional(data: string): boolean {
  if (FIXOS.has(data.slice(5))) return true
  const sexta = pascoa(Number(data.slice(0, 4)))
  sexta.setUTCDate(sexta.getUTCDate() - 2)
  return sexta.toISOString().slice(0, 10) === data
}
