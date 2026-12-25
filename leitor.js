// Transforma uma nota em Markdown em elementos da página. Nunca usa innerHTML: o texto da nota não vira código.
const Leitor = (() => {
  const el = (tag, atributos = {}, ...filhos) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(atributos)) if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
    e.append(...filhos.filter((f) => f !== null && f !== undefined));
    return e;
  };

  const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const ancora = (s) => 't-' + semAcento(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function separarCabecalho(texto) {
    const m = /^---\n([\s\S]*?)\n---\n?/.exec(texto);
    if (!m) return { dados: {}, corpo: texto };
    const dados = {};
    for (const linha of m[1].split('\n')) {
      const p = /^([\p{L}\w-]+):\s*(.*)$/u.exec(linha);
      if (p) dados[p[1].toLowerCase()] = p[2].replace(/^["']|["']$/g, '');
    }
    return { dados, corpo: texto.slice(m[0].length) };
  }

  // Resolve "../x/nota.md" a partir da nota que contém o link. Devolve null se sair do repositório.
  function resolver(origem, alvo) {
    let limpo = alvo.split('#')[0].split('?')[0];
    try { limpo = decodeURIComponent(limpo); } catch { /* fica como está */ }
    const partes = limpo.startsWith('/') ? [] : origem.split('/').slice(0, -1);
    for (const p of limpo.split('/')) {
      if (!p || p === '.') continue;
      if (p === '..') { if (!partes.length) return null; partes.pop(); } else partes.push(p);
    }
    return partes.join('/');
  }

  const LINK = /!?\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/;
  const INTERNO = /!?\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/;

  // Todos os links de uma nota, fora de trechos de código.
  function links(texto) {
    const limpo = separarCabecalho(texto).corpo.replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, '').replace(/`[^`\n]*`/g, '');
    const achados = [];
    for (const m of limpo.matchAll(new RegExp(LINK, 'g'))) if (!/^([a-z][a-z0-9+.-]*:|#)/i.test(m[2])) achados.push({ caminho: m[2] });
    for (const m of limpo.matchAll(new RegExp(INTERNO, 'g'))) achados.push({ nome: m[1].trim() });
    return achados;
  }

  const REGRAS = [
    [/(`+)([\s\S]*?[^`])\1(?!`)/, (m) => el('code', {}, m[2].trim())],
    [INTERNO, (m, c) => c.ligar({ nome: m[1].trim() }, [document.createTextNode(m[2] || m[1])])],
    [LINK, (m, c) => c.ligar({ caminho: m[2] }, linha(m[1] || m[2], { ...c, ligar: (_, f) => el('span', {}, ...f) }))],
    [/\*\*(?=\S)([\s\S]*?\S)\*\*/, (m, c) => el('strong', {}, ...linha(m[1], c))],
    [/~~(?=\S)([\s\S]*?\S)~~/, (m, c) => el('s', {}, ...linha(m[1], c))],
    [/==(?=\S)([\s\S]*?\S)==/, (m, c) => el('mark', {}, ...linha(m[1], c))],
    [/\*(?=[^\s*])([^*]*[^\s*])\*/, (m, c) => el('em', {}, ...linha(m[1], c))],
    [/(?<![\p{L}\p{N}_])_(?=[^\s_])([^_]*[^\s_])_(?![\p{L}\p{N}_])/u, (m, c) => el('em', {}, ...linha(m[1], c))],
    [/https:\/\/[^\s<>()]+[^\s<>().,;:!?]/, (m, c) => c.ligar({ caminho: m[0] }, [document.createTextNode(m[0])])],
  ];

  function linha(texto, c) {
    const saida = [];
    let resto = texto;
    while (resto) {
      let melhor = null;
      for (const [padrao, fazer] of REGRAS) {
        const m = padrao.exec(resto);
        if (m && (!melhor || m.index < melhor.m.index)) melhor = { m, fazer };
      }
      if (!melhor) { saida.push(document.createTextNode(resto)); break; }
      if (melhor.m.index) saida.push(document.createTextNode(resto.slice(0, melhor.m.index)));
      saida.push(melhor.fazer(melhor.m, c));
      resto = resto.slice(melhor.m.index + melhor.m[0].length);
    }
    return saida;
  }

  // Divide "| a | b |" respeitando \| e barras dentro de `código`.
  function celulas(l) {
    const saida = ['']; let codigo = false;
    const t = l.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '\\' && t[i + 1] === '|') { saida[saida.length - 1] += '|'; i++; } else if (t[i] === '|' && !codigo) saida.push('');
      else { if (t[i] === '`') codigo = !codigo; saida[saida.length - 1] += t[i]; }
    }
    return saida.map((s) => s.trim());
  }

  const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  const SEPARA_TABELA = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
  const recuo = (l) => /^\s*/.exec(l)[0].replace(/\t/g, '    ').length;

  function blocos(linhas, c) {
    const saida = [];
    let i = 0;
    while (i < linhas.length) {
      const l = linhas[i];
      if (!l.trim()) { i++; continue; }
      let m;
      if ((m = /^\s*(```+|~~~+)/.exec(l))) {
        const cerca = m[1]; const codigo = [];
        for (i++; i < linhas.length && !linhas[i].trim().startsWith(cerca); i++) codigo.push(linhas[i]);
        i++; saida.push(el('pre', { tabindex: '0' }, el('code', {}, codigo.join('\n')))); continue;
      }
      if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l))) {
        saida.push(el('h' + Math.min(6, m[1].length), { id: ancora(m[2]) }, ...linha(m[2], c))); i++; continue;
      }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { saida.push(el('hr')); i++; continue; }
      if (/^\s*>/.test(l)) {
        const dentro = [];
        for (; i < linhas.length && /^\s*>/.test(linhas[i]); i++) dentro.push(linhas[i].replace(/^\s*>\s?/, ''));
        saida.push(el('blockquote', {}, ...blocos(dentro, c))); continue;
      }
      if (l.includes('|') && i + 1 < linhas.length && linhas[i + 1].includes('-') && SEPARA_TABELA.test(linhas[i + 1])) {
        const titulos = celulas(l); const corpo = el('tbody');
        for (i += 2; i < linhas.length && linhas[i].trim() && linhas[i].includes('|'); i++) {
          const cs = celulas(linhas[i]);
          corpo.append(el('tr', {}, ...titulos.map((t, n) => el('td', { 'data-titulo': t.replace(/[*_`]/g, '') }, el('div', {}, ...linha(cs[n] || '', c))))));
        }
        saida.push(el('div', { class: 'tabela' }, el('table', {}, el('thead', {}, el('tr', {}, ...titulos.map((t) => el('th', { scope: 'col' }, ...linha(t, c))))), corpo)));
        continue;
      }
      if ((m = ITEM.exec(l))) {
        const base = recuo(l); const numerada = /\d/.test(m[2]);
        const lista = el(numerada ? 'ol' : 'ul', numerada && parseInt(m[2], 10) !== 1 ? { start: parseInt(m[2], 10) } : {});
        while (i < linhas.length) {
          const it = ITEM.exec(linhas[i]);
          if (!it || recuo(linhas[i]) > base + 1 || recuo(linhas[i]) < base || /\d/.test(it[2]) !== numerada) break;
          const dentro = [it[3]]; const margem = linhas[i].length - it[3].length;
          for (i++; i < linhas.length; i++) {
            const prox = linhas[i];
            if (!prox.trim()) {
              const seguinte = linhas.slice(i + 1).find((x) => x.trim());
              if (seguinte && recuo(seguinte) > base + 1) { dentro.push(''); continue; }
              break;
            }
            if (recuo(prox) > base + 1) { dentro.push(prox.slice(Math.min(recuo(prox), margem))); continue; }
            if (ITEM.test(prox) || /^(#{1,6}\s|\s*>|\s*```)/.test(prox)) break;
            dentro.push(prox);
          }
          const caixa = /^\[([ xX])\]\s+/.exec(dentro[0]);
          if (caixa) dentro[0] = dentro[0].slice(caixa[0].length);
          const partes = blocos(dentro, c);
          const primeiro = partes[0]?.tagName === 'P' ? [...partes.shift().childNodes] : [];
          const li = el('li', caixa ? { class: caixa[1] === ' ' ? 'tarefa' : 'tarefa feita' } : {}, ...primeiro, ...partes);
          if (caixa) li.prepend(el('span', { class: 'marca-tarefa', role: 'img', 'aria-label': caixa[1] === ' ' ? 'a fazer' : 'feito' }));
          lista.append(li);
          while (i < linhas.length && !linhas[i].trim() && ITEM.test(linhas.slice(i).find((x) => x.trim()) || '') && recuo(linhas.slice(i).find((x) => x.trim())) === base) i++;
        }
        saida.push(lista); continue;
      }
      const par = [];
      for (; i < linhas.length && linhas[i].trim(); i++) {
        if (par.length && (/^(#{1,6}\s|\s*>|\s*(```|~~~))/.test(linhas[i]) || ITEM.test(linhas[i]))) break;
        par.push(linhas[i].trim());
      }
      saida.push(el('p', {}, ...linha(par.join(' '), c)));
    }
    return saida;
  }

  // Texto corrido, sem marcação: para a busca e para a prévia.
  const simples = (t) => t.replace(/^(```|~~~).*$/gm, '').replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, '')
    .replace(new RegExp(LINK, 'g'), '$1').replace(new RegExp(INTERNO, 'g'), (_, a, b) => b || a)
    .replace(/^\s*(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '').replace(/\*\*|~~|==|`/g, '').replace(/^\s*\|\s*|\s*\|\s*$/gm, '').replace(/\s*\|\s*/g, ' · ');

  return { el, semAcento, ancora, separarCabecalho, resolver, links, simples, montar: (texto, c) => blocos(texto.replace(/\r/g, '').split('\n'), c) };
})();
