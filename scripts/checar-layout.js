/**
 * Checador de layout: cole no console do navegador (ou rode pelo navegador automatizado) com a página aberta
 * na largura que quer testar. Devolve um texto com "LAYOUT OK" ou a lista do que estoura a tela.
 *
 * Confere:
 *  - a página não rola para o lado (largura do documento maior que a tela);
 *  - nenhum elemento visível passa da borda direita ou esquerda da tela;
 *  - nenhum texto passa da caixa onde está (botão, etiqueta, célula), a não ser dentro de área que rola de propósito.
 *
 * Larguras usadas no projeto: 360 (Android pequeno), 440 (iPhone 17 Pro Max), 768 (tablet), 1280 (web).
 */
function checarLayout(win = window) {
  const document = win.document
  const getComputedStyle = win.getComputedStyle.bind(win)
  const location = win.location
  const largura = document.documentElement.clientWidth
  const problemas = []
  const nome = (el) => {
    const id = el.id ? `#${el.id}` : ''
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''
    const txt = (el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    return `${el.tagName.toLowerCase()}${id}${cls}${txt ? ` "${txt}"` : ''}`
  }
  const rolaDePropósito = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p)
      if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) return true
    }
    return false
  }
  if (document.documentElement.scrollWidth > largura + 1) {
    problemas.push(`a página rola para o lado: ${document.documentElement.scrollWidth}px de conteúdo em ${largura}px de tela`)
  }
  for (const el of document.body.querySelectorAll('*')) {
    const s = getComputedStyle(el)
    if (s.display === 'none' || s.visibility === 'hidden' || s.position === 'fixed') continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    if (rolaDePropósito(el)) continue
    if (r.right > largura + 1 || r.left < -1) {
      problemas.push(`passa da tela (${Math.round(r.left)}→${Math.round(r.right)}px): ${nome(el)}`)
    } else if (
      el.children.length === 0 &&
      !/^(INPUT|TEXTAREA|SELECT|svg|path|IMG|VIDEO|CANVAS)$/i.test(el.tagName) &&
      s.overflowX === 'visible' &&
      el.scrollWidth > el.clientWidth + 1 &&
      el.clientWidth > 0
    ) {
      problemas.push(`texto estoura a caixa: ${nome(el)}`)
    }
  }
  const unicos = [...new Set(problemas)]
  return unicos.length === 0
    ? `LAYOUT OK em ${largura}px (${location.pathname})`
    : `LAYOUT COM PROBLEMA em ${largura}px (${location.pathname}):\n- ` + unicos.slice(0, 30).join('\n- ')
}

/**
 * Abre cada caminho (do mesmo site) num quadro com a largura pedida e roda o checador dentro dele.
 * Assim dá para testar 360px num computador sem mexer no tamanho da janela.
 * Ex.: await checarLarguras(['/painel', '/painel/laura'])
 */
async function checarLarguras(caminhos = [location.pathname], larguras = [360, 440, 768, 1280]) {
  const saida = []
  for (const caminho of caminhos) {
    for (const w of larguras) {
      const f = document.createElement('iframe')
      f.style.cssText = `position:fixed;left:-99999px;top:0;width:${w}px;height:900px;border:0`
      document.body.appendChild(f)
      await new Promise((ok) => { f.onload = ok; f.src = caminho })
      await new Promise((ok) => setTimeout(ok, 800))
      saida.push(checarLayout(f.contentWindow))
      f.remove()
    }
  }
  return saida.join('\n')
}

checarLayout()
