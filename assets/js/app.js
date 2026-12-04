import { CONFIG } from './config.js';
import { h, nomeBonito, dataCurta, dataLonga, lottie, observarEntradas, reduzMovimento } from './util.js';
import { iniciarPeneira } from './peneira.js';

const $ = (s) => document.querySelector(s);
const CATS = ['Sub-12', 'Sub-14', 'Sub-16', 'Sub-18'];
const SUMULA = 'https://admfutsal.com.br/sumula_online/sumula_imprimir.php?id_jogo=';

// Índices das tuplas compactas de data/stadium.json
const J = { data: 0, hora: 1, gin: 2, casa: 3, time: 4, gs: 5, ga: 6, fase: 7, sumula: 8 };
const C = { fase: 0, chave: 1, pos: 2, pts: 3, j: 4, v: 5, e: 6, d: 7, gp: 8, gc: 9 };

let D; // dados
let ATLETAS = {}; // data/atletas.json: nome e foto autorizados, por ID da FPFS

/** Nome e foto públicos de um atleta. Sem entrada no atletas.json: nome do sync, sem foto. */
function pessoa(id, nomePadrao) {
  const a = ATLETAS[String(id)] || {};
  const foto = typeof a.foto === 'string' && /^assets\/img\/atletas\/[\w.-]+\.(jpe?g|png|webp)$/i.test(a.foto) ? a.foto : '';
  return { nome: (a.nome || nomePadrao || '').slice(0, 40), foto };
}

/** Foto do atleta ou, sem foto, as iniciais no lugar. */
function retrato(p, classe) {
  if (p.foto) return h('img', { class: `${classe} retrato`, src: p.foto, alt: `Foto de ${p.nome}`, loading: 'lazy', decoding: 'async', width: 480, height: 600 });
  const ini = p.nome.split(' ').filter(Boolean).map((x) => x[0]).slice(0, 2).join('');
  return h('span', { class: `${classe} retrato iniciais`, 'aria-hidden': 'true', text: ini });
}
const estado = { cat: 'Sub-18', ano: null, comp: null };

const nomeComp = (c) => (c.div && c.div !== 'Única' ? `${c.camp} ${c.div}` : c.camp);
const jogado = (g) => g[J.gs] != null && g[J.ga] != null;
const resultado = (g) => (!jogado(g) ? 'p' : g[J.gs] > g[J.ga] ? 'v' : g[J.gs] < g[J.ga] ? 'd' : 'e');

function etapa(nomeFase) {
  const f = nomeFase.toUpperCase();
  if (/^1ª FASE$/.test(f)) return { ordem: 1, rotulo: 'Primeira fase', curto: '1F' };
  if (/^2ª FASE/.test(f)) return { ordem: 2, rotulo: 'Segunda fase', curto: '2F' };
  if (/^PRE QUARTAS/.test(f)) return { ordem: 2.5, rotulo: 'Pré-quartas', curto: 'PQ' };
  if (/^PRE /.test(f)) return { ordem: 1, rotulo: 'Fase preliminar', curto: 'PR' };
  if (/SEMI/.test(f)) return { ordem: 4, rotulo: 'Semifinal', curto: 'SF' };
  if (/QUARTAS/.test(f)) return { ordem: 3, rotulo: 'Quartas de final', curto: 'QF' };
  if (/OITAVAS/.test(f)) return { ordem: 2, rotulo: 'Oitavas de final', curto: '8ª' };
  if (/FINAL/.test(f)) return { ordem: 5, rotulo: 'Final', curto: 'F' };
  return { ordem: 0, rotulo: 'Fase de classificação', curto: '' };
}
const taca = (nomeFase, chave) => (`${nomeFase} ${chave}`.match(/OURO|PRATA|BRONZE/i)?.[0] || '').toLowerCase();

function totais(c) {
  const t = { j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pendentes: 0 };
  for (const g of c.jogos) {
    if (!jogado(g)) { t.pendentes++; continue; }
    t.j++; t.gp += g[J.gs]; t.gc += g[J.ga];
    t[resultado(g)]++;
  }
  return t;
}

/** O ponto mais alto de uma competição, já em português de gente. */
function desfecho(c) {
  let melhor = null;
  for (const x of c.cls) {
    const nome = D.fases[x[C.fase]];
    const et = etapa(nome);
    if (!melhor || et.ordem >= melhor.et.ordem) melhor = { et, x, nome };
  }
  if (!melhor) return null;
  const { et, x, nome } = melhor;
  const t = taca(nome, x[C.chave]);
  const chaveTxt = t ? ` da Chave ${t[0].toUpperCase()}${t.slice(1)}` : '';
  if (et.ordem === 5) {
    const campeao = x[C.pos] === 1;
    return { peso: campeao ? 100 : 90, curto: campeao ? '1º' : '2º', trofeu: campeao, titulo: campeao ? `Campeão${chaveTxt}` : `Vice${chaveTxt}`, final: true };
  }
  if (et.ordem === 0) {
    return { peso: 40 - x[C.pos], curto: `${x[C.pos]}º`, titulo: `${x[C.pos]}º lugar na fase de classificação`, posicao: true };
  }
  return { peso: 50 + et.ordem * 8, curto: et.curto, titulo: `${et.rotulo}${chaveTxt}` };
}

/* ---------- Abertura: escudo animado ---------- */
function animarEscudo() {
  const box = $('#escudo');
  if (!window.lottie || reduzMovimento()) return;
  box.classList.add('animando');
  const anim = lottie(box.querySelector('.lottie'), 'logo-intro');
  if (!anim) { box.classList.remove('animando'); return; }
  const fim = () => box.classList.remove('animando');
  anim.addEventListener('complete', fim);
  anim.addEventListener('data_failed', fim);
  setTimeout(fim, 4000); // nunca deixa o escudo escondido
}

/* ---------- Última rodada ---------- */
function rodada() {
  const todos = D.comps.flatMap((c) => c.jogos.filter(jogado).map((g) => ({ g, c })));
  const ultimo = todos.reduce((m, x) => (x.g[J.data] > m ? x.g[J.data] : m), '');
  const doDia = todos.filter((x) => x.g[J.data] === ultimo).sort((a, b) => a.g[J.hora].localeCompare(b.g[J.hora]));
  const lista = $('#rodada-jogos');
  lista.replaceChildren();
  if (!doDia.length) { lista.append(h('li', { text: 'Sem jogos registrados.' })); return; }
  const gin = D.gins[doDia[0].g[J.gin]];
  $('#rodada-info').textContent = `${dataLonga(ultimo)}, no ${nomeBonito(gin)}. ${nomeComp(doDia[0].c)}.`;
  for (const { g, c } of doDia) {
    const adv = nomeBonito(D.times[g[J.time]]);
    const r = resultado(g);
    const li = h('li', { class: `placar-jogo ${r}` },
      h('span', { class: 'cat', text: c.cat }),
      h('span', { class: 'time nosso', text: 'Stadium' }),
      h('span', { class: 'gols', 'aria-label': `Stadium ${g[J.gs]}, ${adv} ${g[J.ga]}` },
        h('b', { text: g[J.gs] }), h('span', { class: 'x', 'aria-hidden': 'true', text: 'x' }), h('b', { text: g[J.ga] })),
      h('span', { class: 'time', text: adv }),
      h('span', { class: 'hora', text: `${g[J.hora]}, ${g[J.casa] ? 'em casa' : 'fora de casa'}${r === 'v' ? '. Vitória' : r === 'e' ? '. Empate' : '. Derrota'}` }),
    );
    lista.append(li);
  }
}

/* ---------- Filtros (a peça interativa) ---------- */
function radios(alvo, nome, valores, atual, rotulo = (v) => v) {
  alvo.replaceChildren(...valores.map((v) => h('label', {},
    h('input', { type: 'radio', name: nome, value: v, checked: String(v) === String(atual) }),
    h('span', { text: rotulo(v) }))));
}

function compsSelecionadas() {
  return D.comps.filter((c) => c.cat === estado.cat && c.ano === estado.ano);
}

function montarFiltros() {
  const anos = [...new Set(D.comps.filter((c) => c.cat === estado.cat).map((c) => c.ano))].sort((a, b) => b - a);
  if (!anos.includes(estado.ano)) estado.ano = anos[0];
  const comps = compsSelecionadas().sort((a, b) => (a.div === 'Única') - (b.div === 'Única'));
  if (!comps.some((c) => c.id === estado.comp)) estado.comp = comps[0]?.id;
  radios($('#op-cat'), 'cat', CATS.filter((c) => D.comps.some((x) => x.cat === c)), estado.cat);
  radios($('#op-ano'), 'ano', anos, estado.ano);
  radios($('#op-camp'), 'comp', comps.map((c) => c.id), estado.comp, (id) => nomeComp(D.comps.find((c) => c.id === id)));
}

function aoFiltrar(e) {
  const { name, value } = e.target;
  if (name === 'cat') estado.cat = value;
  if (name === 'ano') { estado.ano = +value; estado.comp = null; }
  if (name === 'comp') estado.comp = +value;
  montarFiltros();
  desenharSelecao(true);
  const q = new URLSearchParams({ cat: estado.cat, ano: estado.ano, comp: estado.comp });
  history.replaceState(null, '', `?${q}${location.hash}`);
  document.querySelector(`#filtros input[name="${name}"][value="${value}"]`)?.focus();
}

/* ---------- Campanha + jogos ---------- */
function campanha(c) {
  const t = totais(c);
  const cls0 = c.cls[0];
  const classificatoria = cls0 && etapa(D.fases[cls0[C.fase]]).ordem === 0;
  const fim = desfecho(c);

  const grande = classificatoria
    ? h('p', { class: 'posicao num' }, String(cls0[C.pos]), h('small', { text: 'º' }))
    : h('p', { class: 'posicao texto', text: ({ '1º': 'Campeão', '2º': 'Vice', SF: 'Semi', QF: 'Quartas', PQ: 'Pré-quartas', '8ª': 'Oitavas', PR: 'Fase 1', '1F': '1ª fase', '2F': '2ª fase' })[fim?.curto] || fim?.curto || '' });
  const contexto = classificatoria
    ? `lugar na fase de classificação (${nomeBonito(cls0[C.chave])}), com ${cls0[C.pts]} ${cls0[C.pts] === 1 ? 'ponto' : 'pontos'} em ${cls0[C.j]} ${cls0[C.j] === 1 ? 'jogo' : 'jogos'}.`
    : `Até onde o time chegou: ${fim?.titulo}.`;

  const numeros = h('dl', { class: 'numeros' }, ...[
    ['Jogos', t.j], ['Vitórias', t.v], ['Empates', t.e], ['Derrotas', t.d], ['Gols pró', t.gp], ['Gols contra', t.gc],
  ].map(([k, v]) => h('div', {}, h('dt', { text: k }), h('dd', { class: 'num', text: v }))));

  const fases = h('ul', { class: 'fases' }, ...c.cls.map((x) => {
    const nome = D.fases[x[C.fase]];
    return h('li', {}, h('span', { text: nomeBonito(nome) }), h('span', { class: 'num', text: `${x[C.pos]}º, ${x[C.v]}V ${x[C.e]}E ${x[C.d]}D` }));
  }));

  const resumo = h('div', { class: 'resumo' },
    grande,
    h('h3', { text: `${nomeComp(c)} ${c.ano}, ${c.cat}` }),
    h('p', { class: 'contexto', text: contexto }),
    numeros,
    c.cls.length > 1 ? fases : null,
    fim && fim.final ? h('p', { class: 'contexto', text: `Resultado final: ${fim.titulo}.` }) : null,
  );

  const comPlacar = c.jogos.filter(jogado);
  const linhas = comPlacar.map((g) => {
    const r = resultado(g);
    const adv = nomeBonito(D.times[g[J.time]]);
    const fase = etapa(D.fases[g[J.fase]]);
    return h('tr', {},
      h('td', {}, h('span', { class: `res ${r}`, title: { v: 'Vitória', e: 'Empate', d: 'Derrota', p: 'Sem placar' }[r] },
        { v: 'V', e: 'E', d: 'D', p: '–' }[r]), h('span', { class: 'sr', text: { v: 'Vitória', e: 'Empate', d: 'Derrota', p: 'Sem placar' }[r] })),
      h('td', { class: 'num', text: dataCurta(g[J.data]) }),
      h('td', { class: 'adv' }, `${g[J.casa] ? '' : '@ '}${adv}`, fase.ordem ? h('span', { class: 'nota', text: ` (${fase.rotulo.toLowerCase()})` }) : null),
      h('td', { class: 'placar-cel', text: jogado(g) ? `${g[J.gs]} x ${g[J.ga]}` : '–' }),
      h('td', { class: 'local', text: nomeBonito(D.gins[g[J.gin]]) }),
      h('td', {}, g[J.sumula] ? h('a', { href: SUMULA + encodeURIComponent(g[J.sumula]), target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Súmula do jogo contra ${adv}` }, 'Súmula') : ''),
    );
  });

  const tabela = h('div', { class: 'jogos-caixa' },
    h('h3', { text: `Jogos (${comPlacar.length})` }),
    h('div', { class: 'tabela-rolagem', tabindex: '0', role: 'region', 'aria-label': 'Tabela de jogos' },
      h('table', { class: 'jogos' },
        h('caption', { class: 'sr', text: `Jogos do Stadium no ${nomeComp(c)} ${c.ano}, ${c.cat}. @ indica jogo fora de casa.` }),
        h('thead', {}, h('tr', {}, ...['Resultado', 'Data', 'Adversário', 'Placar', 'Ginásio', 'Súmula'].map((x, i) => h('th', { scope: 'col', class: i === 4 ? 'local' : null }, i === 0 ? h('span', { class: 'sr', text: x }) : x)))),
        h('tbody', {}, ...linhas))),
  );
  return [resumo, tabela];
}

/* ---------- Artilharia ---------- */
function artilharia(c) {
  const art = c.art;
  const box = $('#artilharia-conteudo');
  if (!art.length) { box.replaceChildren(h('p', { text: 'Nenhum gol registrado nesta competição.' })); return; }
  const [lider, ...resto] = art;
  const max = lider[1];
  const pl = pessoa(lider[2], lider[0]);
  const empatados = art.filter((a) => a[1] === max).length;
  box.replaceChildren(
    h('div', { class: `lider${pl.foto ? ' com-foto' : ''}` },
      pl.foto ? retrato(pl, 'lider-foto') : null,
      h('p', { class: 'gols-grande num', text: max }),
      h('p', { class: 'nome', text: pl.nome }),
      h('p', { class: 'nota', text: `${max === 1 ? 'gol' : 'gols'} no ${nomeComp(c)} ${c.ano}, ${c.cat}${empatados > 1 ? `, empatado com mais ${empatados - 1}` : ''}.` })),
    h('ol', { class: 'ranking', 'aria-label': 'Demais artilheiros' }, ...resto.slice(0, 12).map(([n, g, id]) =>
      h('li', {}, h('span', { class: 'n', text: pessoa(id, n).nome }), h('span', { class: 'barra-gols', 'data-w': g / max }), h('span', { class: 'g num', text: g })))),
  );
  box.querySelectorAll('.barra-gols').forEach((b) => { b.style.width = `${Math.max(4, b.dataset.w * 100)}%`; });
}

function desenharSelecao(animar = false) {
  const c = D.comps.find((x) => x.id === estado.comp);
  if (!c) return;
  const camp = $('#campanha');
  camp.replaceChildren(...campanha(c));
  artilharia(c);
  if (animar && !reduzMovimento()) for (const el of [camp, $('#artilharia-conteudo')]) { el.classList.remove('troca'); void el.offsetWidth; el.classList.add('troca'); }
  observarEntradas($('#artilharia'));
}

/* ---------- Artilheiros de todos os tempos ---------- */
function sempre() {
  const soma = new Map();
  for (const c of D.comps) for (const [n, g, id] of c.art) {
    const k = id || n;
    const s = soma.get(k) || { n, id, g: 0, cats: new Set() };
    s.g += g; s.cats.add(c.cat); soma.set(k, s);
  }
  const top = [...soma.values()].sort((a, b) => b.g - a.g || a.n.localeCompare(b.n)).slice(0, 8);
  $('#sempre').replaceChildren(...top.map((s) => { const p = pessoa(s.id, s.n); return h('li', {},
    retrato(p, 'sempre-foto'),
    h('span', { class: 'g num', text: s.g }), h('span', { class: 'n', text: p.nome }),
    h('span', { class: 'nota', text: [...s.cats].sort().join(', ') })); }));
}

/* ---------- Campanhas por temporada ---------- */
function temporadas() {
  const anos = [...new Set(D.comps.map((c) => c.ano))].sort((a, b) => b - a);
  const alvo = $('#temporadas');
  const trofeus = [];
  alvo.replaceChildren(...anos.map((ano) => {
    // Agrupa o mesmo desfecho no mesmo campeonato (ex.: as quatro categorias nas pré-quartas).
    const grupos = new Map();
    for (const c of D.comps.filter((x) => x.ano === ano)) {
      const f = desfecho(c); if (!f) continue;
      const k = f.final ? `${c.id}` : `${nomeComp(c)}|${f.titulo}`;
      const g = grupos.get(k) || { c, f, cats: [] };
      g.cats.push(c.cat); g.f = g.f.peso >= f.peso ? g.f : f; grupos.set(k, g);
    }
    const cg = D.copaGeral;
    const nossoCg = cg?.ano === ano && cg.tabela.find((r) => /STADIUM/i.test(r[1]));
    if (nossoCg) grupos.set('copa-geral', { c: { camp: 'Copa União', div: 'Única' }, cats: ['todas as categorias'], f: { peso: 75, curto: `${nossoCg[0]}º`, titulo: `${nossoCg[0]}º lugar geral entre ${cg.tabela.length} clubes`, geral: true } });
    const itens = [...grupos.values()].sort((a, b) => b.f.peso - a.f.peso).slice(0, 5);
    return h('article', { class: 'temporada revela' },
      h('h3', { class: 'ano num', text: ano }),
      h('ul', {}, ...itens.map(({ c, f, cats }) => {
        const ordenadas = cats.sort((a, b) => a.localeCompare(b, 'pt', { numeric: true }));
        const listaCats = f.geral ? 'soma das quatro categorias' : ordenadas.length > 1 ? `${ordenadas.slice(0, -1).join(', ')} e ${ordenadas.at(-1)}` : ordenadas[0];
        let detalhe = `${nomeComp(c)}, ${listaCats}`;
        if (f.final) {
          const g = [...c.jogos].reverse().find((x) => etapa(D.fases[x[J.fase]]).ordem === 5 && jogado(x));
          if (g) detalhe += `. Final: ${g[J.gs]} x ${g[J.ga]} contra ${nomeBonito(D.times[g[J.time]])}${g[J.gs] === g[J.ga] ? ', decidida na prorrogação ou nos pênaltis' : ''}`;
        }
        const icone = h('span', { class: `icone${f.trofeu ? ' trofeu' : ''}`, 'aria-hidden': 'true', text: f.trofeu ? '' : f.curto });
        if (f.trofeu) trofeus.push(icone);
        return h('li', {}, icone, h('div', {}, h('strong', { text: f.titulo }), h('span', { class: 'nota', text: detalhe })));
      })));
  }));
  // Troféu animado nas campanhas de título; sem Lottie, mostra "1º".
  for (const t of trofeus) { if (!lottie(t, 'trofeu', { loop: false })) { t.classList.remove('trofeu'); t.textContent = '1º'; } }
}

/* ---------- Copa União: classificação geral (soma das categorias) ---------- */
function copaGeral() {
  const cg = D.copaGeral;
  const alvo = $('#copa-geral');
  if (!cg || !cg.tabela?.length) { alvo.hidden = true; return; }
  const nosso = cg.tabela.find((r) => /STADIUM/i.test(r[1]));
  const linha = (r) => h('tr', { class: /STADIUM/i.test(r[1]) ? 'nosso' : null },
    h('td', { class: 'num', text: `${r[0]}º` }), h('td', { class: 'adv', text: nomeBonito(r[1]) }),
    h('td', { class: 'num forte', text: r[2] }), h('td', { class: 'num', text: r[3] }),
    h('td', { class: 'num', text: `${r[4]}-${r[5]}-${r[6]}` }), h('td', { class: 'num', text: `${r[7]}:${r[8]}` }));
  const tabela = (linhas) => h('table', { class: 'jogos copa' },
    h('caption', { class: 'sr', text: `${cg.titulo} ${cg.ano}` }),
    h('thead', {}, h('tr', {}, ...['Pos.', 'Clube', 'Pontos', 'Jogos', 'V-E-D', 'Gols'].map((x) => h('th', { scope: 'col', text: x })))),
    h('tbody', {}, ...linhas.map(linha)));
  alvo.replaceChildren(
    h('div', { class: 'copa-resumo' },
      h('p', { class: 'posicao num' }, String(nosso[0]), h('small', { text: 'º' })),
      h('h3', { text: `Copa União ${cg.ano}` }),
      h('p', { class: 'contexto', text: `Classificação geral entre ${cg.tabela.length} clubes, somando as quatro categorias: ${nosso[2]} pontos em ${nosso[3]} jogos, ${nosso[4]} vitórias, ${nosso[5]} empates e ${nosso[6]} derrotas, ${nosso[7]} gols marcados.` })),
    h('div', { class: 'tabela-rolagem', tabindex: '0', role: 'region', 'aria-label': 'Classificação geral da Copa União' },
      tabela(cg.tabela.slice(0, 10)),
      h('details', { class: 'mais' }, h('summary', { text: `Ver os ${cg.tabela.length} clubes` }), tabela(cg.tabela.slice(10)))),
  );
}

/* ---------- O clube ---------- */
function fatos() {
  let jogos = 0, gols = 0, vitorias = 0;
  for (const c of D.comps) for (const g of c.jogos) if (jogado(g)) { jogos++; gols += g[J.gs]; if (g[J.gs] > g[J.ga]) vitorias++; }
  const fmt = new Intl.NumberFormat('pt-BR');
  $('#fatos').replaceChildren(...[
    ['competições na FPFS desde 2024', D.comps.length], ['jogos oficiais', jogos], ['gols marcados', gols], ['vitórias', vitorias],
  ].map(([k, v]) => h('div', {}, h('dt', { text: k }), h('dd', { class: 'num', text: fmt.format(v) }))));

  const links = [];
  if (CONFIG.instagram) links.push(h('a', { class: 'botao', href: `https://instagram.com/${encodeURIComponent(CONFIG.instagram)}`, rel: 'noopener noreferrer', target: '_blank' }, 'Instagram do clube'));
  if (CONFIG.whatsapp) links.push(h('a', { class: links.length ? 'link' : 'botao', href: `https://wa.me/${CONFIG.whatsapp.replace(/\D/g, '')}`, rel: 'noopener noreferrer', target: '_blank' }, 'Falar no WhatsApp'));
  if (CONFIG.email) links.push(h('a', { class: 'link', href: `mailto:${CONFIG.email}` }, CONFIG.email));
  if (!links.length) links.push(h('a', { class: 'botao', href: '#peneira' }, 'Falar com o clube pela peneira'));
  $('#contato').replaceChildren(...links);

  $('#fonte').textContent = `Resultados, tabelas e artilharia: Súmula Online da Federação Paulista de Futsal, atualizados em ${dataCurta(D.geradoEm)}/${D.geradoEm.slice(0, 4)}.`;
}

/* ---------- Navegação ---------- */
function menu() {
  const b = $('.menu-botao'); const nav = $('#menu');
  b.addEventListener('click', () => { const ab = nav.classList.toggle('aberto'); b.setAttribute('aria-expanded', ab); });
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) { nav.classList.remove('aberto'); b.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('aberto')) { nav.classList.remove('aberto'); b.setAttribute('aria-expanded', 'false'); b.focus(); } });
}

async function iniciar() {
  menu();
  iniciarPeneira();
  observarEntradas();
  const carregando = lottie(document.querySelector('.lottie-bola'), 'loader-bola', { loop: true });
  try {
    const r = await fetch('data/stadium.json', { credentials: 'same-origin' });
    if (!r.ok) throw new Error(r.status);
    D = await r.json();
    ATLETAS = await fetch('data/atletas.json', { credentials: 'same-origin' }).then((x) => (x.ok ? x.json() : {})).then((x) => x.atletas || {}).catch(() => ({}));
  } catch {
    $('#rodada-jogos').replaceChildren(h('li', {}, 'Não foi possível carregar os resultados agora. ', h('a', { class: 'link', href: 'https://deveventos.admfutsal.com.br/' }, 'Ver na Súmula Online da FPFS')));
    return;
  } finally { carregando?.destroy(); }

  // Estado inicial: URL compartilhável (?cat=Sub-14&ano=2025&comp=868) ou a temporada mais recente.
  const q = new URLSearchParams(location.search);
  estado.cat = CATS.includes(q.get('cat')) ? q.get('cat') : 'Sub-18';
  estado.ano = +q.get('ano') || Math.max(...D.comps.map((c) => c.ano));
  estado.comp = +q.get('comp') || null;
  montarFiltros();
  $('#filtros').addEventListener('change', aoFiltrar);
  $('#filtros').addEventListener('submit', (e) => e.preventDefault());
  rodada(); desenharSelecao(); sempre(); copaGeral(); temporadas(); fatos();
  document.querySelector('#resultados .link, .acoes .link').textContent = `Ver resultados de ${estado.ano}`;
  observarEntradas();
}

window.addEventListener('DOMContentLoaded', () => { iniciar(); });
window.addEventListener('load', animarEscudo);
