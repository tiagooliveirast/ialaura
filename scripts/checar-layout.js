/**
 * Checador de layout: rode com a página aberta na largura que quer testar (modo dispositivo do DevTools
 * ou navegador automatizado redimensionado). Devolve "LAYOUT OK" ou a lista do que estoura a tela.
 * O site bloqueia ser aberto dentro de quadro (X-Frame-Options), por isso não há atalho com iframe.
 *
 * Confere:
 *  - a página não rola para o lado;
 *  - nenhum elemento visível passa da borda da tela (inclusive barras fixas);
 *  - nenhum texto passa da caixa onde está, na largura ou na altura (quando a altura é fixa).
 * Ignora o que está escondido de propósito: invisível, transparente, fora da tela por transform,
 * dentro de área que rola de propósito ou cortada de propósito (overflow hidden/clip no pai).
 *
 * Larguras do projeto: 360 (Android pequeno), 440 (iPhone 17 Pro Max), 768 (tablet), 1280 (web).
 */
function checarLayout(win = window) {
  const document = win.document
  const estilo = (el) => win.getComputedStyle(el)
  const largura = document.documentElement.clientWidth
  const problemas = []
  const nome = (el) => {
    const id = el.id ? `#${el.id}` : ''
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''
    const txt = (el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    return `${el.tagName.toLowerCase()}${id}${cls}${txt ? ` "${txt}"` : ''}`
  }
  const escondido = (el) => {
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const s = estilo(p)
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return true
      if (s.transform !== 'none' && p !== el) {
        const r = p.getBoundingClientRect()
        if (r.right <= 0 || r.left >= largura) return true
      }
    }
    return false
  }
  const recortadoDePropósito = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = estilo(p)
      if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) return true
    }
    return false
  }
  const temTextoProprio = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())

  if (document.documentElement.scrollWidth > largura + 1) {
    problemas.push(`a página rola para o lado: ${document.documentElement.scrollWidth}px de conteúdo em ${largura}px de tela`)
  }
  for (const el of document.body.querySelectorAll('*')) {
    if (/^(svg|path|g|circle|rect|line|polyline|polygon|defs|use|script|style|noscript|br)$/i.test(el.tagName)) continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) continue
    if (r.right <= 0 || r.left >= largura) continue // inteiro fora da tela (menu fechado etc.): o usuário não vê
    if (escondido(el)) continue
    const s = estilo(el)
    if ((r.right > largura + 1 || r.left < -1) && !recortadoDePropósito(el)) {
      problemas.push(`passa da tela (${Math.round(r.left)}→${Math.round(r.right)}px): ${nome(el)}`)
      continue
    }
    if (!temTextoProprio(el) || /^(INPUT|TEXTAREA|SELECT|OPTION)$/.test(el.tagName)) continue
    if (s.display === 'inline') continue // inline não tem caixa própria; quem estoura é o pai, checado abaixo
    const cortaDePropósito = s.textOverflow === 'ellipsis' || /(auto|scroll)/.test(s.overflowX)
    if (!cortaDePropósito && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
      problemas.push(`texto estoura a caixa na largura: ${nome(el)}`)
    }
    const alturaFixa = s.height !== 'auto' && !/(auto|scroll)/.test(s.overflowY)
    if (alturaFixa && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 2 && s.webkitLineClamp === 'none') {
      problemas.push(`texto estoura a caixa na altura: ${nome(el)}`)
    }
  }
  const unicos = [...new Set(problemas)]
  return unicos.length === 0
    ? `LAYOUT OK em ${largura}px (${win.location.pathname})`
    : `LAYOUT COM PROBLEMA em ${largura}px (${win.location.pathname}):\n- ` + unicos.slice(0, 30).join('\n- ')
}

checarLayout()
