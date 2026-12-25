// O painel do Kora Cérebro. Esta página não contém nenhuma nota: lê tudo do GitHub com a chave de leitura guardada neste aparelho.
(() => {
  const DONO = 'korabusinessnetwork'; const REPO = 'kora-cerebro'; const RAMO = 'main';
  const API = `https://api.github.com/repos/${DONO}/${REPO}`; const SITE = `https://github.com/${DONO}/${REPO}`;
  const INICIO = 'Inicio.md'; const CADA = 60000;
  const { el, semAcento } = Leitor;
  const $ = (id) => document.getElementById(id);

  // Dentro da página de outra pessoa o painel não abre: evita que alguém engane o toque.
  if (window.top !== window.self) { document.body.replaceChildren('Abra o painel direto no navegador.'); return; }

  const guardar = (k, v) => { try { if (v === null) localStorage.removeItem('cerebro.' + k); else localStorage.setItem('cerebro.' + k, v); } catch { /* sem espaço: segue sem guardar */ } };
  const ler = (k) => { try { return localStorage.getItem('cerebro.' + k); } catch { return null; } };

  let chave = ler('chave'); let notas = new Map(); let arquivos = new Set(); let versao = null; let gravadoEm = null; let conferidoEm = null;
  let grupoAtivo = null; let mapa = null; let passos = 0; let buscando = false; let relogio = 0;

  /* ---------- GitHub ---------- */

  class Falha extends Error { constructor(tipo, texto) { super(texto); this.tipo = tipo; } }

  async function pedir(caminho, k = chave, bruto) {
    let r;
    try {
      r = await fetch(caminho.startsWith('https:') ? caminho : API + caminho, { cache: bruto ? 'force-cache' : 'no-cache', credentials: 'omit', headers: { Authorization: 'Bearer ' + k, Accept: bruto ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' } });
    } catch { throw new Falha('rede', 'Sem conexão com o GitHub agora.'); }
    if (r.ok) return bruto ? r.text() : r.json();
    if (r.status === 401) throw new Falha('chave', 'O GitHub não aceitou essa chave. Ela pode ter vencido ou sido apagada. Crie outra e cole aqui.');
    if (r.status === 404) throw new Falha('chave', `Essa chave não enxerga o ${REPO}. No GitHub, marque "Only select repositories" e escolha o ${REPO}.`);
    if (r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0')) throw new Falha('rede', 'O GitHub pediu uma pausa. Tento de novo daqui a pouco.');
    if (r.status === 403) throw new Falha('chave', 'Essa chave não tem permissão para ler o conteúdo. Crie outra pelo botão acima.');
    throw new Falha('rede', `O GitHub respondeu com erro ${r.status}.`);
  }

  async function baixar(k = chave) {
    const ponta = await pedir(`/commits/${RAMO}`, k);
    conferidoEm = new Date();
    if (ponta.sha === versao) return null;
    const arvore = await pedir(`/git/trees/${ponta.commit.tree.sha}?recursive=1`, k);
    const lista = arvore.tree.filter((a) => a.type === 'blob');
    let guardadas = {};
    try { guardadas = JSON.parse(ler('notas') || '{}'); } catch { /* guardado estragado: baixa tudo */ }
    const textos = {}; const fila = lista.filter((a) => /\.md$/i.test(a.path) && !a.path.split('/').some((p) => p.startsWith('.')));
    const ordem = fila.map((a) => a.path);
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let a = fila.shift(); a; a = fila.shift()) {
        const velha = guardadas.notas?.[a.path];
        textos[a.path] = { sha: a.sha, texto: velha?.sha === a.sha ? velha.texto : await pedir(`/git/blobs/${a.sha}`, k, true) };
      }
    }));
    const pacote = { versao: ponta.sha, gravadoEm: ponta.commit.committer.date, arquivos: lista.map((a) => a.path), notas: Object.fromEntries(ordem.map((c) => [c, textos[c]])) };
    return pacote;
  }

  /* ---------- Notas ---------- */

  const nomeArquivo = (c) => c.split('/').pop().replace(/\.md$/i, '');
  const PALETA = 6;
  let grupos = [];
  const corDe = (id) => { const i = grupos.findIndex((x) => x.id === id); return getComputedStyle(document.documentElement).getPropertyValue(i < 0 ? '--cor-apoio' : grupos[i].cor).trim(); };

  function grupoDe(c) {
    const p = c.split('/');
    if (p[0] === 'projetos' && p.length > 2) return p[1];
    if (p[0] === 'geral' || c === INICIO) return 'geral';
    return 'apoio';
  }

  function montarNotas(pacote) {
    versao = pacote.versao; gravadoEm = new Date(pacote.gravadoEm); arquivos = new Set(pacote.arquivos);
    notas = new Map();
    for (const [caminho, { sha, texto }] of Object.entries(pacote.notas)) {
      const { dados, corpo } = Leitor.separarCabecalho(texto.replace(/\r/g, ''));
      const titulo = /^#\s+(.+?)\s*#*$/m.exec(corpo)?.[1].replace(/[*_`]/g, '') || nomeArquivo(caminho).replace(/[-_]/g, ' ').replace(/^./, (l) => l.toUpperCase());
      const sessao = /(^|\/)sessoes\//.test(caminho);
      const data = /^\d{4}-\d{2}-\d{2}/.exec(dados.data || '')?.[0] || /^\d{4}-\d{2}-\d{2}/.exec(nomeArquivo(caminho))?.[0] || null;
      const semTitulo = corpo.replace(/^#\s+.+$/m, '');
      const texto2 = Leitor.simples(semTitulo).trim();
      notas.set(caminho, { caminho, sha, titulo, corpo: semTitulo, simples: texto2, procura: semAcento(titulo + '\n' + texto2 + '\n' + caminho), sessao, data, dados, grupo: grupoDe(caminho), saem: new Set(), chegam: new Set(), pasta: new Set() });
    }
    // Assuntos: cada projeto usa o nome e a página principal dele.
    const ids = [...new Set([...notas.values()].map((n) => n.grupo))];
    const projetos = ids.filter((g) => g !== 'geral' && g !== 'apoio').sort();
    grupos = [...projetos.map((id, i) => {
      const principal = notas.get(`projetos/${id}/${id}.md`); if (principal) principal.principal = true;
      return { id, nome: principal?.titulo || id.replace(/-/g, ' '), cor: `--cor-${i % PALETA + 1}`, principal };
    }), ...(ids.includes('geral') ? [{ id: 'geral', nome: 'Geral', cor: '--cor-geral', principal: notas.get(INICIO) }] : []), ...(ids.includes('apoio') ? [{ id: 'apoio', nome: 'Regras e modelos', cor: '--cor-apoio' }] : [])];
    const inicio = notas.get(INICIO); if (inicio) inicio.centro = true;
    for (const n of notas.values()) {
      const nomeGrupo = grupos.find((g) => g.id === n.grupo)?.nome || '';
      n.rotulo = n.centro ? 'Início' : n.caminho === 'README.md' ? 'Leia-me' : n.principal || n.sessao ? n.titulo : n.titulo.replace(new RegExp(`\\s+(do|da|de)\\s+${nomeGrupo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '');
      if (n.caminho.startsWith('modelos/')) n.rotulo = 'Modelo de ' + nomeArquivo(n.caminho).replace(/-/g, ' ').replace('sessao', 'sessão');
      if (n.centro || n.caminho === 'README.md' || n.caminho.startsWith('modelos/')) n.titulo = n.rotulo;
    }
    // Ligações escritas nas notas.
    const porNome = new Map(); for (const n of notas.values()) for (const k of [nomeArquivo(n.caminho), n.titulo]) if (!porNome.has(semAcento(k))) porNome.set(semAcento(k), n.caminho);
    achar = ({ caminho, nome }, origem) => {
      if (nome) return porNome.get(semAcento(nome.replace(/\.md$/i, '').split('/').pop())) || null;
      return Leitor.resolver(origem, caminho);
    };
    for (const n of notas.values()) for (const l of Leitor.links(n.corpo)) { const d = notas.get(achar(l, n.caminho)); if (d && d !== n) { n.saem.add(d.caminho); d.chegam.add(n.caminho); } }
    // Resumo de sessão que ninguém citou fica preso à página principal do assunto, com linha tracejada.
    for (const n of notas.values()) {
      if (n.saem.size + n.chegam.size || n === inicio) continue;
      const pai = grupos.find((g) => g.id === n.grupo)?.principal || inicio;
      if (pai && pai !== n) { n.pasta.add(pai.caminho); pai.pasta.add(n.caminho); }
    }
  }
  let achar = () => null;

  /* ---------- Telas ---------- */

  const largo = matchMedia('(min-width: 900px)');
  const dataCurta = (d) => { const [a, m, dia] = d.split('-').map(Number); return new Date(a, m - 1, dia).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(a === new Date().getFullYear() ? {} : { year: 'numeric' }) }).replace('.', ''); };
  const enderecoNota = (c) => '#/nota/' + c.split('/').map(encodeURIComponent).join('/');
  const ponto = (g) => el('span', { class: 'ponto ' + (grupos.find((x) => x.id === g)?.cor.slice(2) || 'cor-apoio'), 'aria-hidden': 'true' });

  function itemNota(n, trecho, nome) {
    return el('a', { class: 'item', href: enderecoNota(n.caminho), 'data-nota': n.caminho }, ponto(n.grupo),
      el('span', { class: 'item-texto' }, el('span', { class: 'item-titulo' }, nome || (trecho ? n.titulo : n.rotulo)), trecho ? el('span', { class: 'item-trecho' }, ...trecho) : null),
      n.data ? el('time', { datetime: n.data }, dataCurta(n.data)) : null);
  }

  // Procura todas as palavras, sem ligar para acento, e põe na frente quem tem no título.
  function procurar(termo) {
    const palavras = semAcento(termo).split(/\s+/).filter(Boolean); const saida = [];
    for (const n of notas.values()) {
      if (!palavras.every((p) => n.procura.includes(p))) continue;
      const t = semAcento(n.titulo); let pontos = 0;
      for (const p of palavras) pontos += (t.includes(p) ? 20 : 0) + Math.min(8, n.procura.split(p).length - 1);
      saida.push({ n, pontos });
    }
    return { palavras, achadas: saida.sort((a, b) => b.pontos - a.pontos || (b.n.data || '').localeCompare(a.n.data || '')).map((x) => x.n) };
  }
  // Marca as palavras achadas. O texto sem acento pode ter outro tamanho, então anda letra por letra.
  function marcar(texto, palavras) {
    const letras = [...texto]; const plano = []; const dono = [];
    letras.forEach((c, i) => { for (const d of semAcento(c)) { plano.push(d); dono.push(i); } });
    const s = plano.join(''); const acesas = new Set();
    for (const p of palavras) for (let i = s.indexOf(p); i >= 0; i = s.indexOf(p, i + p.length)) for (let j = 0; j < p.length; j++) acesas.add(dono[i + j]);
    const saida = []; let atual = ''; let ligado = false;
    const fechar = () => { if (atual) saida.push(ligado ? el('mark', {}, atual) : atual); atual = ''; };
    letras.forEach((c, i) => { if (acesas.has(i) !== ligado) { fechar(); ligado = !ligado; } atual += c; });
    fechar(); return saida;
  }
  function trechoDe(n, palavras) {
    const linhas = n.simples.split('\n').map((l) => l.trim()).filter(Boolean);
    const l = linhas.find((x) => palavras.every((p) => semAcento(x).includes(p))) || linhas.find((x) => palavras.some((p) => semAcento(x).includes(p))) || linhas[0] || '';
    const i = Math.max(0, semAcento(l).indexOf(palavras.find((p) => semAcento(l).includes(p)) || '') - 40); const ini = i ? l.indexOf(' ', i) + 1 : 0;
    return marcar((ini ? '…' : '') + l.slice(ini, ini + 130) + (l.length > ini + 130 ? '…' : ''), palavras);
  }

  function desenharLista() {
    const corpo = $('lista-corpo'); const termo = $('busca').value.trim();
    if (termo) {
      const { palavras, achadas } = procurar(termo);
      corpo.replaceChildren(el('p', { class: 'contagem', role: 'status' }, achadas.length ? `${achadas.length} ${achadas.length === 1 ? 'nota' : 'notas'}` : `Nenhuma nota fala de "${termo}". Tente uma palavra só.`), ...achadas.map((n) => itemNota(n, trechoDe(n, palavras))));
    } else {
      const blocos = [];
      const recentes = [...notas.values()].filter((n) => n.sessao && n.data).sort((a, b) => b.data.localeCompare(a.data) || a.titulo.localeCompare(b.titulo)).slice(0, 4);
      if (recentes.length) blocos.push(el('section', {}, el('h2', {}, 'O que aconteceu por último'), ...recentes.map((n) => itemNota(n))));
      for (const g of grupos) {
        const suas = [...notas.values()].filter((n) => n.grupo === g.id);
        const peso = (n) => (n === g.principal ? 0 : 1);
        const paginas = suas.filter((n) => !n.sessao).sort((a, b) => peso(a) - peso(b) || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
        const sessoes = suas.filter((n) => n.sessao).sort((a, b) => (b.data || '').localeCompare(a.data || ''));
        blocos.push(el('section', {}, el('h2', {}, ponto(g.id), g.nome), ...paginas.map((n) => itemNota(n, null, n.principal && 'Visão geral')),
          sessoes.length ? el('details', { 'data-grupo': g.id, open: abertos.has(g.id) }, el('summary', {}, `Resumos de sessão (${sessoes.length})`), ...sessoes.map((n) => itemNota(n))) : null));
      }
      corpo.replaceChildren(...blocos);
      corpo.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', () => abertos[d.open ? 'add' : 'delete'](d.dataset.grupo)));
    }
    acenderItem();
  }
  const abertos = new Set();
  const acenderItem = () => document.querySelectorAll('#lista .item').forEach((a) => { if (a.dataset.nota === rota().nota) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });

  function desenharLegenda() {
    $('legenda').replaceChildren(...grupos.map((g) => {
      const b = el('button', { type: 'button', 'aria-pressed': String(grupoAtivo === g.id) }, ponto(g.id), g.nome);
      b.addEventListener('click', () => { grupoAtivo = grupoAtivo === g.id ? null : g.id; fecharPrevia(); mapa.destacar(grupoAtivo); desenharLegenda(); });
      return b;
    }));
  }

  function desenharMapa() {
    const arestas = []; const vistas = new Set();
    for (const n of notas.values()) for (const [conjunto, pasta] of [[n.saem, false], [n.pasta, true]]) for (const d of conjunto) {
      const k = [n.caminho, d].sort().join('|'); if (!vistas.has(k)) { vistas.add(k); arestas.push({ de: n.caminho, para: d, pasta }); }
    }
    mapa.dados([...notas.values()].map((n) => ({ id: n.caminho, rotulo: n.rotulo, grupo: n.grupo, sessao: n.sessao, centro: !!n.centro, principal: !!n.principal })), arestas);
  }

  function mostrarPrevia(c) {
    const n = notas.get(c); if (!n) return;
    const ligadas = new Set([...n.saem, ...n.chegam, ...n.pasta]).size;
    const resumo = n.simples.split('\n').map((l) => l.trim()).find((l) => l.length > 30) || '';
    const fechar = el('button', { type: 'button', class: 'icone', 'aria-label': 'Fechar prévia' }, '\u00d7'); fechar.addEventListener('click', fecharPrevia);
    $('previa').replaceChildren(el('div', { class: 'previa-topo' }, el('p', { class: 'fraco' }, ponto(n.grupo), grupos.find((g) => g.id === n.grupo).nome, n.data ? `, ${dataCurta(n.data)}` : ''), fechar),
      el('h2', {}, n.titulo), el('p', { class: 'resumo' }, resumo), el('a', { class: 'botao forte', href: enderecoNota(c) }, 'Abrir a nota'), el('p', { class: 'fraco' }, ligadas === 1 ? 'Ligada a 1 nota' : `Ligada a ${ligadas} notas`));
    $('previa').hidden = false; mapa.margens({ baixo: $('previa').offsetHeight + 20 }); mapa.marcar(c); mapa.centrar(c);
  }
  function fecharPrevia() { $('previa').hidden = true; mapa?.margens({ baixo: 30 }); mapa?.marcar(largo.matches ? rota().nota : null); }

  function contexto(origem) {
    return { ligar(alvo, filhos) {
      const c = alvo.caminho;
      if (c && /^(https?:|mailto:)/i.test(c)) return el('a', { href: c, target: '_blank', rel: 'noopener noreferrer', class: 'fora' }, ...filhos);
      if (c && c.startsWith('#')) { const a = el('a', { href: enderecoNota(origem) }, ...filhos); a.addEventListener('click', (e) => { e.preventDefault(); document.getElementById(Leitor.ancora(decodeURIComponent(c.slice(1))))?.scrollIntoView(); }); return a; }
      if (c && /^[a-z][a-z0-9+.-]*:/i.test(c)) return el('span', {}, ...filhos);
      const destino = achar(alvo, origem);
      if (destino && notas.has(destino)) return el('a', { href: enderecoNota(destino), class: 'interno' }, ...filhos);
      if (destino && [...arquivos].some((a) => a === destino || a.startsWith(destino + '/'))) return el('a', { href: `${SITE}/${arquivos.has(destino) ? 'blob' : 'tree'}/${RAMO}/${destino.split('/').map(encodeURIComponent).join('/')}`, target: '_blank', rel: 'noopener noreferrer', class: 'fora' }, ...filhos);
      return el('span', { class: 'quebrado', title: 'Esta nota ainda não existe' }, ...filhos);
    } };
  }

  function desenharNota(c) {
    const caixa = $('nota'); const n = notas.get(c);
    const voltar = el('button', { type: 'button', class: 'voltar' }, el('span', { 'aria-hidden': 'true' }, '‹'), largo.matches ? 'Fechar' : 'Voltar');
    voltar.addEventListener('click', () => { if (passos > 0 && !largo.matches) history.back(); else location.hash = '#/'; });
    if (!n) { caixa.replaceChildren(el('header', { class: 'nota-topo' }, voltar), el('div', { class: 'texto' }, el('h1', {}, 'Nota não encontrada'), el('p', {}, 'Ela pode ter mudado de nome ou sido apagada. Procure na lista de notas.'))); return; }
    const noMapa = el('button', { type: 'button', class: 'ver-mapa' }, 'Ver no mapa');
    noMapa.addEventListener('click', () => { if (largo.matches) { mapa.marcar(c); mapa.centrar(c); } else { location.hash = '#/'; setTimeout(() => mostrarPrevia(c), 60); } });
    const bloco = (titulo, conjunto) => { const l = [...conjunto].map((x) => notas.get(x)).filter(Boolean).sort((a, b) => (b.data || '').localeCompare(a.data || '') || a.rotulo.localeCompare(b.rotulo, 'pt-BR')); return l.length ? el('section', { class: 'ligadas' }, el('h2', {}, titulo), ...l.map((x) => itemNota(x))) : null; };
    const soSaem = new Set([...n.saem].filter((x) => !n.chegam.has(x)));
    const filhas = [...n.pasta].filter((x) => notas.get(x)?.sessao); const maes = [...n.pasta].filter((x) => !filhas.includes(x));
    caixa.replaceChildren(
      el('header', { class: 'nota-topo' }, voltar, noMapa),
      el('div', { class: 'texto' },
        el('p', { class: 'fraco origem' }, ponto(n.grupo), grupos.find((g) => g.id === n.grupo).nome, n.sessao ? ', resumo de sessão' : '', n.data ? `, ${dataCurta(n.data)}` : ''),
        el('h1', {}, n.titulo), ...Leitor.montar(n.corpo, contexto(c))),
      ...[bloco('Notas que apontam para cá', n.chegam), bloco('Esta nota aponta para', soSaem), bloco('Resumos de sessão', filhas), bloco('Faz parte de', maes)].filter(Boolean),
      el('p', { class: 'rodape-nota' }, el('a', { href: `${SITE}/blob/${RAMO}/${c.split('/').map(encodeURIComponent).join('/')}`, target: '_blank', rel: 'noopener noreferrer', class: 'fora' }, 'Abrir no GitHub')));
  }

  function rota() {
    const h = location.hash; const m = /^#\/nota\/(.+)$/.exec(h);
    if (m) { try { return { tela: 'nota', nota: decodeURIComponent(m[1]) }; } catch { return { tela: 'mapa' }; } }
    return { tela: h === '#/notas' ? 'notas' : 'mapa' };
  }
  function mostrar() {
    const r = rota(); const p = $('painel');
    p.dataset.tela = r.tela; $('nota').hidden = r.tela !== 'nota'; $('previa').hidden = true; mapa.margens({ baixo: 30 });
    document.querySelectorAll('#abas a').forEach((a) => { if (a.dataset.aba === r.tela) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (r.tela === 'nota') { desenharNota(r.nota); $('nota').scrollTop = 0; $('nota').focus({ preventScroll: true }); }
    mapa.marcar(r.nota || null); acenderItem();
    if (r.nota && largo.matches) requestAnimationFrame(() => mapa.centrar(r.nota));
    document.title = r.nota && notas.get(r.nota) ? `${notas.get(r.nota).titulo} | Kora Cérebro` : 'Kora Cérebro';
  }

  /* ---------- Vida do painel ---------- */

  let calarRecado = 0;
  function recado(texto, segundos = 5) { const r = $('recado'); r.textContent = texto; r.hidden = false; clearTimeout(calarRecado); calarRecado = setTimeout(() => { r.hidden = true; }, segundos * 1000); }

  function aplicar(pacote) {
    const antes = notas; const primeira = !antes.size;
    const mudou = primeira ? [] : Object.entries(pacote.notas).filter(([c, n]) => antes.get(c)?.sha !== n.sha).map(([c]) => c);
    montarNotas(pacote);
    if (primeira) abrir(); else {
      const rola = $('nota').scrollTop; if (!grupos.some((g) => g.id === grupoAtivo)) grupoAtivo = null;
      desenharLista(); desenharLegenda(); desenharMapa();
      const r = rota(); if (r.nota && (mudou.length || !notas.has(r.nota))) { desenharNota(r.nota); $('nota').scrollTop = rola; mapa.marcar(r.nota); }
      if (mudou.length) recado(mudou.length === 1 ? `Nota nova ou atualizada: ${notas.get(mudou[0]).titulo}` : `${mudou.length} notas novas ou atualizadas`);
    }
  }
  function abrir() {
    $('entrada').hidden = true; $('painel').hidden = false;
    mapa ??= Mapa($('tela'), { corDe, aoTocar: (c) => { if (largo.matches) location.hash = enderecoNota(c); else mostrarPrevia(c); }, aoVazio: () => { if (largo.matches && rota().nota) location.hash = '#/'; else fecharPrevia(); } });
    desenharLista(); desenharLegenda(); desenharMapa(); mostrar();
    clearInterval(relogio); relogio = setInterval(() => { if (!document.hidden) conferir(); }, CADA);
  }

  async function conferir(pediu) {
    if (buscando || !chave) return; buscando = true;
    try {
      const pacote = await baixar(); if (!chave) return;
      if (pacote) { guardar('notas', JSON.stringify(pacote)); aplicar(pacote); }
      if (pediu && !pacote) recado('Já está tudo em dia.');
    } catch (e) {
      if (e.tipo === 'chave') { pedirChave(e.message); return; }
      if (!notas.size) pedirChave(e.message); else if (pediu) recado(e.message + ' Mostrando o que já estava guardado.');
    } finally { buscando = false; situacao(); }
  }
  function situacao() {
    const quando = (d) => d.toLocaleString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace('.', '');
    $('situacao').textContent = notas.size ? `${notas.size} notas. Última gravação no cérebro: ${quando(gravadoEm)}. ${conferidoEm ? `Conferido no GitHub: ${quando(conferidoEm)}. ` : ''}Com o painel aberto, ele confere sozinho a cada minuto.` : '';
  }

  function pedirChave(motivo) { clearInterval(relogio); $('painel').hidden = true; $('entrada').hidden = false; $('erro-chave').textContent = motivo || ''; $('chave').value = ''; if ($('ajustes').open) $('ajustes').close(); }

  // A chave pode ter sido criada com acesso demais. Confere tentando abrir outro repositório privado da conta.
  async function chaveAmpla(k) {
    try {
      const outros = (await pedir('https://api.github.com/user/repos?visibility=private&per_page=5', k)).filter((r) => r.name !== REPO);
      for (const r of outros) { try { await pedir(`https://api.github.com/repos/${r.full_name}/commits?per_page=1`, k); return true; } catch { /* não abre: bom */ } }
    } catch { /* sem resposta: não dá para saber */ }
    return false;
  }

  /* ---------- Chave no gerenciador de senhas do navegador ---------- */

  // Só o Chrome e parentes têm isso. Nos outros, o preenchimento comum do campo de senha continua valendo.
  const cofre = 'PasswordCredential' in window && navigator.credentials ? navigator.credentials : null;
  const CONTA = 'kora-cerebro';
  // Mostra o aviso "Salvar senha?" do navegador. Quem decide é a pessoa: a página não fica sabendo a resposta.
  async function oferecerSalvar(k) {
    if (!cofre) return false;
    try { await cofre.store(new PasswordCredential({ id: CONTA, name: 'Kora Cérebro', password: k })); return true; } catch { return false; }
  }
  async function pegarSalva(modo) {
    if (!cofre) return null;
    try { return (await cofre.get({ password: true, mediation: modo }))?.password?.trim() || null; } catch { return null; }
  }

  // Abre com uma chave e, se der certo, guarda neste aparelho. Devolve o motivo quando não dá.
  async function entrar(k) {
    if (/^gh[a-z]_/.test(k)) return 'Essa é uma chave do tipo antigo, que abre a conta inteira. Apague ela no GitHub e crie outra pelo botão "Criar a chave no GitHub".';
    if (!/^github_pat_\w{20,}$/.test(k)) return 'Isso não parece a chave do cérebro. Ela começa com github_pat_ e aparece uma vez só, logo depois de criar.';
    try {
      versao = null; const pacote = await baixar(k);
      chave = k; guardar('chave', k); guardar('notas', JSON.stringify(pacote));
      notas = new Map(); aplicar(pacote); situacao(); return '';
    } catch (x) { return x.tipo ? x.message : 'Algo falhou ao abrir. Tente de novo.'; }
  }
  async function conferirAmpla() {
    const ampla = await chaveAmpla(chave); guardar('ampla', ampla ? '1' : null); avisoChave();
    if (ampla) recado('Essa chave abre mais do que o cérebro. Veja em Ajustes como trocar.', 9);
  }
  async function entrarComSalva(modo) {
    const erro = $('erro-salva'); const botao = $('usar-salva'); botao.disabled = true; erro.textContent = '';
    const k = await pegarSalva(modo);
    if (k && modo === 'optional' && !k.startsWith('github_pat_')) { /* senha de outra página do mesmo endereço: ignora */ } else if (k && !chave) { erro.textContent = 'Abrindo...'; erro.textContent = await entrar(k); if (chave) conferirAmpla(); }
    else if (!k && modo === 'required') erro.textContent = 'Nenhuma chave escolhida. Se a lista não apareceu, confira se este Chrome está na mesma conta Google e se a chave foi salva no outro aparelho.';
    botao.disabled = false;
  }

  $('form-chave').addEventListener('submit', async (e) => {
    e.preventDefault(); const k = $('chave').value.trim(); const erro = $('erro-chave'); const botao = e.target.querySelector('button');
    botao.disabled = true; erro.textContent = 'Abrindo...'; erro.textContent = await entrar(k); botao.disabled = false;
    if (!erro.textContent) { $('chave').value = ''; await oferecerSalvar(k); conferirAmpla(); }
  });
  function avisoChave() { $('aviso-chave').hidden = !ler('ampla'); $('aviso-chave').textContent = `A chave deste aparelho abre outros repositórios privados. O mais seguro é apagar ela no GitHub e criar outra só para o ${REPO}.`; }

  $('nome-repo').textContent = REPO; $('ver-github').href = SITE;
  $('criar-chave').href = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({ name: 'Painel do Kora Cerebro', description: 'Leitura do kora-cerebro pelo painel', target_name: DONO, expires_in: '366', contents: 'read' });
  let espera = 0; $('busca').addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(desenharLista, 90); });
  $('busca').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); desenharLista(); const a = $('lista-corpo').querySelector('.item'); if ($('busca').value.trim() && a && largo.matches) a.click(); else $('busca').blur(); } });
  $('mais').addEventListener('click', () => mapa.zoom(1.5)); $('menos').addEventListener('click', () => mapa.zoom(1 / 1.5)); $('enquadrar').addEventListener('click', () => { fecharPrevia(); mapa.enquadrar(); });
  $('abrir-ajustes').addEventListener('click', () => { situacao(); avisoChave(); $('ajustes').showModal(); });
  $('fechar-ajustes').addEventListener('click', () => $('ajustes').close());
  $('salvar-chave').addEventListener('click', async () => {
    $('ajustes').close();
    recado(await oferecerSalvar(chave) ? 'Toque em Salvar no aviso do Chrome. Se ele não apareceu, a chave já pode estar salva.' : 'Este navegador não deixou salvar. Tente pelo Chrome.', 9);
  });
  $('usar-salva').addEventListener('click', () => entrarComSalva('required'));
  $('com-salva').hidden = $('salvar-chave').hidden = !cofre;
  $('atualizar').addEventListener('click', () => { $('ajustes').close(); conferir(true); });
  $('sair').addEventListener('click', async () => { try { sessionStorage.setItem('cerebro.saiu', '1'); await cofre?.preventSilentAccess(); } catch { /* segue saindo */ } for (const k of ['chave', 'notas', 'ampla']) guardar(k, null); chave = null; location.hash = '#/'; location.reload(); });
  window.addEventListener('hashchange', () => { passos++; if (notas.size && !$('painel').hidden) mostrar(); });
  largo.addEventListener('change', () => { if (notas.size) mostrar(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) conferir(); });

  // Abre na hora com o que já estava guardado e confere as novidades em seguida.
  if (chave) {
    try { const p = JSON.parse(ler('notas') || 'null'); if (p?.notas) aplicar(p); } catch { guardar('notas', null); }
    if (!notas.size) recado('Abrindo o cérebro...', 20);
    conferir().then(() => { if (notas.size && $('recado').textContent === 'Abrindo o cérebro...') $('recado').hidden = true; });
  } else {
    pedirChave();
    // Aparelho novo com a chave salva no Chrome: entra sem colar nada. Logo depois de sair, espera a pessoa pedir.
    let saiu = null; try { saiu = sessionStorage.getItem('cerebro.saiu'); sessionStorage.removeItem('cerebro.saiu'); } catch { /* segue */ }
    if (cofre && !saiu) entrarComSalva('optional');
  }
})();
