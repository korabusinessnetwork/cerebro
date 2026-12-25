// O mapa: bolinhas que se empurram e linhas que puxam, desenhadas num canvas, com toque, arraste e pinça.
const Mapa = (tela, { aoTocar, aoVazio, corDe }) => {
  const g = tela.getContext('2d');
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let nos = []; let arestas = []; let porId = new Map(); let vizinhos = new Map();
  let L = 0; let A = 0; let vista = { x: 0, y: 0, z: 1 }; let alvo = null;
  let calor = 0; let marcado = null; let sobre = null; let grupo = null; let quadro = 0; let mexeu = false; let cores = {};

  const lerCores = () => {
    const e = getComputedStyle(document.documentElement);
    for (const k of ['fundo', 'texto', 'fraco', 'fio', 'fio-forte']) cores[k] = e.getPropertyValue('--' + k).trim();
  };
  const pedir = () => { if (!quadro) quadro = requestAnimationFrame(passo); };
  // Número fixo a partir do nome: o mapa abre sempre com o mesmo desenho.
  const sorte = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

  function dados(novosNos, novasArestas) {
    if (!L) medir();
    const antes = porId; const grupos = [...new Set(novosNos.map((n) => n.grupo))];
    porId = new Map();
    nos = novosNos.map((n) => {
      const v = antes.get(n.id);
      const giro = (grupos.indexOf(n.grupo) / grupos.length + sorte(n.id) * 0.16) * 2 * Math.PI;
      const longe = n.centro ? 0 : 90 + 90 * sorte(n.id + '*');
      const no = { ...n, x: v ? v.x : Math.cos(giro) * longe, y: v ? v.y : Math.sin(giro) * longe, vx: 0, vy: 0 };
      porId.set(n.id, no); return no;
    });
    vizinhos = new Map(nos.map((n) => [n.id, new Set()]));
    arestas = novasArestas.map((a) => ({ ...a, de: porId.get(a.de), para: porId.get(a.para) })).filter((a) => a.de && a.para);
    for (const a of arestas) { vizinhos.get(a.de.id).add(a.para.id); vizinhos.get(a.para.id).add(a.de.id); }
    for (const n of nos) n.raio = (n.sessao ? 4 : 6) + Math.min(9, 2.1 * Math.sqrt(vizinhos.get(n.id).size)) + (n.centro ? 3 : 0);
    if (!porId.has(marcado)) marcado = null;
    calor = 1;
    if (!antes.size) { for (let i = 0; i < Math.min(320, 60000 / nos.length); i++) empurrar(); enquadrar(true); if (calmo) calor = 0; }
    pedir();
  }

  function empurrar() {
    // Tela em pé pede mapa em pé: puxa menos para o centro no lado comprido.
    const forma = L && A ? Math.max(0.35, Math.min(2.2, (L / A) ** 1.6)) : 1; const puxaX = 0.012 / forma; const puxaY = 0.012 * forma;
    for (let i = 0; i < nos.length; i++) {
      const a = nos[i];
      for (let j = i + 1; j < nos.length; j++) {
        const b = nos[j]; let dx = a.x - b.x; let dy = a.y - b.y;
        const d2 = dx * dx + dy * dy || 0.01;
        if (d2 > 160000) continue;
        const f = (a.grupo === b.grupo ? 1500 : 2600) * calor / d2; const d = Math.sqrt(d2);
        dx *= f / d; dy *= f / d; a.vx += dx; a.vy += dy; b.vx -= dx; b.vy -= dy;
      }
      a.vx -= a.x * puxaX * calor; a.vy -= a.y * puxaY * calor;
    }
    for (const a of arestas) {
      const dx = a.para.x - a.de.x; const dy = a.para.y - a.de.y; const d = Math.hypot(dx, dy) || 0.1;
      const longe = a.de.grupo === a.para.grupo ? 62 : 120;
      const f = (d - longe) / d * 0.07 * calor;
      const pd = vizinhos.get(a.de.id).size; const pp = vizinhos.get(a.para.id).size; const parte = pp / (pd + pp);
      a.de.vx += dx * f * parte * 2; a.de.vy += dy * f * parte * 2; a.para.vx -= dx * f * (1 - parte) * 2; a.para.vy -= dy * f * (1 - parte) * 2;
    }
    for (const n of nos) {
      if (n.preso) { n.vx = n.vy = 0; continue; }
      const v = Math.hypot(n.vx, n.vy); const teto = v > 30 ? 30 / v : 1;
      n.x += n.vx * teto; n.y += n.vy * teto; n.vx *= 0.58; n.vy *= 0.58;
    }
    calor *= 0.985;
  }

  function passo() {
    quadro = 0;
    if (calor > 0.02) empurrar();
    if (alvo) {
      const k = calmo ? 1 : 0.2;
      for (const e of ['x', 'y', 'z']) vista[e] += (alvo[e] - vista[e]) * k;
      if (Math.abs(alvo.x - vista.x) + Math.abs(alvo.y - vista.y) < 0.5 && Math.abs(alvo.z - vista.z) < 0.002) { vista = alvo; alvo = null; }
    }
    desenhar();
    if (calor > 0.02 || alvo) pedir();
  }

  // Encurta o nome sem partir palavra.
  const curto = (t, max) => { if (t.length <= max) return t; const c = t.slice(0, max); return c.slice(0, Math.max(c.lastIndexOf(' '), max * 0.6)).replace(/[\s,;:]+$/, '') + '…'; };

  function desenhar() {
    const r = devicePixelRatio || 1;
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, L, A);
    const foco = sobre || marcado; const perto = foco ? vizinhos.get(foco) : null;
    const vivo = (n) => (foco ? n.id === foco || perto.has(n.id) : !grupo || n.grupo === grupo);
    const px = (n) => (n.x * vista.z + vista.x); const py = (n) => (n.y * vista.z + vista.y);
    for (const forte of [false, true]) {
      for (const a of arestas) {
        const ligada = foco ? a.de.id === foco || a.para.id === foco : grupo && a.de.grupo === grupo && a.para.grupo === grupo;
        if (!!ligada !== forte) continue;
        g.beginPath(); g.moveTo(px(a.de), py(a.de)); g.lineTo(px(a.para), py(a.para));
        g.strokeStyle = forte ? (foco ? corDe(porId.get(foco).grupo) : corDe(grupo)) : cores.fio;
        g.lineWidth = forte ? 2 : 1.25; g.globalAlpha = forte ? 0.9 : foco || grupo ? 0.35 : 1;
        g.setLineDash(a.pasta ? [3, 5] : []); g.stroke();
      }
    }
    g.setLineDash([]);
    const escala = Math.max(0.75, Math.min(1.7, Math.sqrt(vista.z)));
    for (const n of nos) {
      const x = px(n); const y = py(n); const q = n.raio * escala; n.q = q;
      g.globalAlpha = vivo(n) ? 1 : 0.2;
      g.beginPath(); g.arc(x, y, q + 2, 0, 7); g.fillStyle = cores.fundo; g.fill();
      g.beginPath(); g.arc(x, y, n.sessao ? q - 1 : q, 0, 7);
      if (n.sessao) { g.strokeStyle = corDe(n.grupo); g.lineWidth = 2.5; g.stroke(); } else { g.fillStyle = corDe(n.grupo); g.fill(); }
      if (n.id === marcado) { g.beginPath(); g.arc(x, y, q + 5, 0, 7); g.strokeStyle = cores.texto; g.lineWidth = 2; g.stroke(); }
    }
    // Nomes: os mais importantes primeiro, e só se couberem sem bater em outro.
    const ocupado = nos.map((n) => [px(n) - n.q, py(n) - n.q, px(n) + n.q, py(n) + n.q]);
    const peso = (n) => (n.id === foco ? 1e4 : 0) + (foco && perto.has(n.id) ? 1e3 : 0) + (n.centro ? 500 : 0) + (n.principal ? 300 : 0) + (n.sessao ? 0 : 60) + vizinhos.get(n.id).size;
    g.textAlign = 'center'; g.textBaseline = 'top'; g.lineJoin = 'round';
    for (const n of [...nos].sort((a, b) => peso(b) - peso(a))) {
      if (!vivo(n)) continue;
      const claro = n.id === foco || (foco && perto.has(n.id)) || grupo;
      if (n.sessao && !claro && vista.z < 1.25) continue;
      const grande = n.centro || n.principal || n.id === foco;
      g.font = `${grande ? 700 : 500} ${grande ? 15 : 13}px system-ui, Roboto, sans-serif`;
      const alt = grande ? 18 : 16; const x = px(n); const y = py(n);
      if (x < -20 || x > L + 20 || y < -30 || y > A + 30) continue;
      let posto = false;
      for (const max of n.id === foco ? [40] : [26, 15]) { if (posto) break;
      const nome = curto(n.rotulo, max); const larg = g.measureText(nome).width;
      const meio = n.id === foco ? Math.max(larg / 2 + 6, Math.min(L - larg / 2 - 6, x)) : x;
      for (const [cx, cy] of [[meio, y + n.q + 4], [meio, y - n.q - alt - 3], [x + n.q + 5 + larg / 2, y - alt / 2], [x - n.q - 5 - larg / 2, y - alt / 2]]) {
        const c = [cx - larg / 2 - 2, cy - 1, cx + larg / 2 + 2, cy + alt];
        if (n.id !== foco && (c[0] < 2 || c[2] > L - 2)) continue;
        if (n.id !== foco && ocupado.some((o) => c[0] < o[2] && c[2] > o[0] && c[1] < o[3] && c[3] > o[1])) continue;
        ocupado.push(c); g.globalAlpha = 1;
        g.strokeStyle = cores.fundo; g.lineWidth = 4; g.strokeText(nome, cx, cy);
        g.fillStyle = n.sessao && n.id !== foco ? cores.fraco : cores.texto; g.fillText(nome, cx, cy); posto = true; break;
      }
      }
    }
    g.globalAlpha = 1;
  }

  // Margens que a legenda, os botões e a prévia ocupam por cima do mapa.
  let margem = { topo: 70, baixo: 30, lado: 46 };
  function enquadrar(ja) {
    if (!nos.length || !L) return;
    const quem = grupo ? nos.filter((n) => n.grupo === grupo) : nos;
    const xs = quem.map((n) => n.x); const ys = quem.map((n) => n.y);
    const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
    const z = Math.max(0.15, Math.min(1.9, (L - margem.lado * 2) / (x1 - x0 || 1), (A - margem.topo - margem.baixo - 30) / (y1 - y0 || 1)));
    const nova = { z, x: L / 2 - (x0 + x1) / 2 * z, y: margem.topo + (A - margem.topo - margem.baixo) / 2 - (y0 + y1) / 2 * z };
    if (ja) { vista = nova; alvo = null; } else alvo = nova;
    mexeu = false; pedir();
  }
  function centrar(id) {
    const n = porId.get(id); if (!n || !L) return;
    const z = Math.max(vista.z, 1.1);
    alvo = { z, x: L / 2 - n.x * z, y: margem.topo + (A - margem.topo - margem.baixo) / 2 - n.y * z }; mexeu = true; pedir();
  }
  function zoom(fator, cx = L / 2, cy = A / 2, suave) {
    const de = alvo && suave ? alvo : vista; const z = Math.max(0.15, Math.min(5, de.z * fator)); const k = z / de.z;
    const nova = { z, x: cx - (cx - de.x) * k, y: cy - (cy - de.y) * k };
    if (suave) alvo = nova; else { vista = nova; alvo = null; }
    mexeu = true; pedir();
  }

  function medir() {
    const c = tela.getBoundingClientRect(); if (!c.width || !c.height) return;
    const r = devicePixelRatio || 1; const primeira = !L; const dl = c.width - L; const da = c.height - A;
    L = c.width; A = c.height; tela.width = Math.round(L * r); tela.height = Math.round(A * r);
    if (primeira || !mexeu) enquadrar(true); else for (const v of [vista, alvo]) if (v) { v.x += dl / 2; v.y += da / 2; }
    desenhar();
  }
  new ResizeObserver(medir).observe(tela);

  // Toque e mouse
  const dedos = new Map(); let gesto = null;
  const ponto = (e) => { const c = tela.getBoundingClientRect(); return { x: e.clientX - c.left, y: e.clientY - c.top }; };
  function achar(p, folga) {
    let melhor = null; let menor = Infinity;
    for (const n of nos) {
      const d = Math.hypot(n.x * vista.z + vista.x - p.x, n.y * vista.z + vista.y - p.y) - (n.q || n.raio);
      if (d < folga && d < menor) { menor = d; melhor = n; }
    }
    return melhor;
  }
  tela.addEventListener('pointerdown', (e) => {
    tela.setPointerCapture(e.pointerId); const p = ponto(e); dedos.set(e.pointerId, p); alvo = null;
    if (dedos.size === 1) gesto = { ini: p, ult: p, no: achar(p, e.pointerType === 'mouse' ? 4 : 18), andou: false };
    else if (gesto) { if (gesto.no) gesto.no.preso = false; gesto.no = null; gesto.andou = true; }
  });
  tela.addEventListener('pointermove', (e) => {
    const p = ponto(e);
    if (!dedos.has(e.pointerId)) {
      if (e.pointerType !== 'mouse') return;
      const n = achar(p, 4); const id = n ? n.id : null; tela.style.cursor = id ? 'pointer' : 'grab';
      if (id !== sobre) { sobre = id; pedir(); }
      return;
    }
    if (dedos.size === 2) {
      const [a, b] = [...dedos.entries()].map(([id, q]) => [q, id === e.pointerId ? p : q]);
      const antes = Math.hypot(a[0].x - b[0].x, a[0].y - b[0].y) || 1; const agora = Math.hypot(a[1].x - b[1].x, a[1].y - b[1].y) || 1;
      vista.x += (a[1].x + b[1].x - a[0].x - b[0].x) / 2; vista.y += (a[1].y + b[1].y - a[0].y - b[0].y) / 2;
      zoom(agora / antes, (a[1].x + b[1].x) / 2, (a[1].y + b[1].y) / 2);
    } else if (dedos.size === 1 && gesto) {
      if (!gesto.andou && Math.hypot(p.x - gesto.ini.x, p.y - gesto.ini.y) > 7) { gesto.andou = true; mexeu = true; }
      if (gesto.andou) {
        if (gesto.no) {
          gesto.no.preso = true; gesto.no.x = (p.x - vista.x) / vista.z; gesto.no.y = (p.y - vista.y) / vista.z; calor = Math.max(calor, 0.35);
        } else { vista.x += p.x - gesto.ult.x; vista.y += p.y - gesto.ult.y; }
        pedir();
      }
      gesto.ult = p;
    }
    dedos.set(e.pointerId, p);
  });
  const soltar = (e) => {
    if (!dedos.delete(e.pointerId) || dedos.size || !gesto) return;
    const { no, andou } = gesto; gesto = null;
    if (no) no.preso = false;
    if (!andou && e.type === 'pointerup') { if (no) aoTocar(no.id); else aoVazio(); }
  };
  tela.addEventListener('pointerup', soltar); tela.addEventListener('pointercancel', soltar);
  tela.addEventListener('pointerleave', () => { if (sobre) { sobre = null; pedir(); } });
  tela.addEventListener('wheel', (e) => { e.preventDefault(); const p = ponto(e); zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), p.x, p.y); }, { passive: false });

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { lerCores(); pedir(); });
  lerCores();
  return {
    dados, enquadrar, centrar, zoom: (f) => zoom(f, undefined, undefined, true),
    marcar(id) { marcado = porId.has(id) ? id : null; sobre = null; pedir(); },
    destacar(gr) { grupo = gr; enquadrar(); },
    margens(m) { margem = { ...margem, ...m }; },
    onde(id) { const n = porId.get(id); return n && { x: n.x * vista.z + vista.x, y: n.y * vista.z + vista.y }; },
  };
};
