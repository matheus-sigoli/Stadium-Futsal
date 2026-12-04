// Parser sem dependências para as páginas da Súmula Online da FPFS
// (https://deveventos.admfutsal.com.br). Funções puras: recebem HTML/JSON
// e devolvem dados; a rede fica em sync-fpfs.mjs.

export const CLUBE = /STADIUM/i;

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decode(s) {
  return String(s ?? '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}
export const text = (html) => decode(String(html ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Mapa { 'pills-fase-123': 'NOME DA FASE' } a partir dos links das abas. */
export function phaseNames(html) {
  const m = {};
  for (const [, id, label] of html.matchAll(/<a\b[^>]*href="#(pills-fase-[\w-]+)"[^>]*>([\s\S]*?)<\/a>/g)) m[id] = text(label);
  return m;
}

/** Divide a página em painéis de fase: [{ id, html }]. */
export function panes(html) {
  const starts = [...html.matchAll(/<div\b[^>]*class="[^"]*\btab-pane\b[^"]*"[^>]*id="(pills-fase-[\w-]+)"|<div\b[^>]*id="(pills-fase-[\w-]+)"[^>]*class="[^"]*\btab-pane\b/g)]
    .map((m) => ({ id: m[1] || m[2], at: m.index }));
  return starts.map((s, i) => ({ id: s.id, html: html.slice(s.at, starts[i + 1]?.at ?? html.length) }));
}

const rows = (html) => [...html.matchAll(/<tr\b[\s\S]*?<\/tr>/g)].map((m) => m[0]);
const cells = (tr) => [...tr.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => m[1]);

/** Linhas de classificação do clube em cada fase (ignora visões "por chave" e "total"). */
export function parseClassificacao(html) {
  const names = phaseNames(html);
  const out = [];
  for (const p of panes(html)) {
    if (/-chave$|total/.test(p.id)) continue;
    for (const tr of rows(p.html)) {
      const td = cells(tr).map(text);
      if (!CLUBE.test(td[2] || '')) continue;
      const n = (i) => (td[i] === '' || td[i] == null || isNaN(+td[i]) ? null : +td[i]);
      out.push({ fase: names[p.id] || p.id, chave: td[0], pos: parseInt(td[1], 10), pts: n(3), j: n(4), v: n(5), e: n(6), d: n(7), gp: n(8), gc: n(9) });
    }
  }
  return out;
}

/** Jogos do clube: data (dd/mm), hora, ginásio, mandante, placar, visitante, súmula. */
export function parseJogos(html) {
  const names = phaseNames(html);
  const out = [];
  for (const p of panes(html)) {
    for (const tr of rows(p.html)) {
      if (!CLUBE.test(tr)) continue;
      const td = cells(tr);
      const clubes = [...tr.matchAll(/<span\b[^>]*class="[^"]*\bnome_clube\b[^"]*"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => text(m[1]));
      const placar = text(tr.match(/<span\b[^>]*class="result"[^>]*>([\s\S]*?)<\/span>/)?.[1]);
      const sumula = tr.match(/id_jogo=(\d+)/)?.[1] ?? null;
      out.push({ fase: names[p.id] || p.id, data: text(td[0]), hora: text(td[1]), gin: text(td[2]), casa: clubes[0], placar, fora: clubes[1], sumula });
    }
  }
  return out;
}

/** Artilheiros do clube. Usa a aba "Geral" quando existe; senão soma as fases. */
export function parseArtilharia(html) {
  const names = phaseNames(html);
  const all = [];
  for (const p of panes(html)) {
    for (const tr of rows(p.html)) {
      const td = cells(tr);
      if (!CLUBE.test(text(td[2]))) continue;
      all.push({ fase: names[p.id] || p.id, nome: text(td[1]), gols: +text(td[3]) || 0, id: tr.match(/data-idjogador="(\d+)"/)?.[1] ?? null });
    }
  }
  const base = all.some((s) => s.fase === 'Geral') ? all.filter((s) => s.fase === 'Geral') : all;
  const acc = new Map();
  for (const s of base) {
    const k = s.id || s.nome;
    const cur = acc.get(k) || { nome: s.nome, gols: 0, id: s.id };
    cur.gols += s.gols;
    acc.set(k, cur);
  }
  return [...acc.values()].sort((a, b) => b.gols - a.gols);
}

const titleCase = (w) => w.toLocaleLowerCase('pt-BR').replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('pt-BR'));
const SUFIXOS = new Set(['JUNIOR', 'JÚNIOR', 'FILHO', 'NETO', 'SOBRINHO']);

/**
 * Nome público do atleta: primeiro nome + último sobrenome.
 * Atletas são menores de idade; o nome completo nunca é publicado.
 */
export function nomePublico(nome) {
  const p = String(nome).trim().split(/\s+/);
  if (p.length < 2) return titleCase(p[0] || '');
  let ultimo = p[p.length - 1];
  if (SUFIXOS.has(ultimo.toUpperCase()) && p.length > 2) ultimo = `${p[p.length - 2]} ${ultimo}`;
  return titleCase(`${p[0]} ${ultimo}`);
}

// Nomes que a regra geral encurta mal (siglas soltas, times "A"/"B").
const NOMES_FIXOS = [
  [/CORINTHIANS/i, 'CORINTHIANS (ATIVO)'],
  [/S[ÃA]O CAETANO FUTEBOL CLUBE/i, 'SÃO CAETANO FC (RSFC)'],
  [/STADIUM/i, 'STADIUM FUTSAL'],
];

/** Encurta nomes longos de adversários ("ASSOCIAÇÃO X | X" → "X"), sem perder o "- A"/"- B". */
export function nomeTime(n) {
  n = String(n || '').trim();
  for (const [re, fixo] of NOMES_FIXOS) if (re.test(n)) return fixo;
  if (n.includes('|')) return n.split('|').pop().trim();
  if (/ - /.test(n) && n.length > 30) {
    const partes = n.split(' - ').map((x) => x.trim());
    const ult = partes.pop();
    return ult.length <= 2 ? `${partes.pop()} - ${ult}` : ult;
  }
  return n;
}

/** Classificação geral da Copa União (soma das categorias): [[pos, clube, pts, j, v, e, d, gp, gc]]. */
export function parseCopaGeral(html) {
  const out = [];
  for (const tr of rows(html)) {
    const td = cells(tr).map(text);
    if (td.length < 9 || !/^\d+$/.test(td[0])) continue;
    const n = (i) => (isNaN(+td[i]) ? 0 : +td[i]);
    out.push([+td[0], nomeTime(td[1]), n(2), n(3), n(4), n(5), n(6), n(7), n(8)]);
  }
  return out;
}

/** Converte o que foi extraído de um evento no formato compacto do site. */
export function compactar(eventos, geradoEm) {
  const gins = [], times = [], fases = [];
  const ix = (a, v) => { let i = a.indexOf(v); if (i < 0) { a.push(v); i = a.length - 1; } return i; };
  const comps = eventos.map((e) => {
    const jogos = e.jogos.map((g) => {
      const mandante = CLUBE.test(g.casa || '');
      const adv = nomeTime(mandante ? g.fora : g.casa);
      const m = (g.placar || '').match(/(\d+)\s*x\s*(\d+)/);
      let gs = null, ga = null;
      if (m) { const a = +m[1], b = +m[2]; gs = mandante ? a : b; ga = mandante ? b : a; }
      const [dd, mm] = g.data.split('/');
      return [`${e.ano}-${mm}-${dd}`, g.hora.replace('h', ''), ix(gins, g.gin), mandante ? 1 : 0, ix(times, adv), gs, ga, ix(fases, g.fase), g.sumula ? +g.sumula : 0];
    }).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    // a FPFS às vezes repete uma linha zerada da mesma fase
    const cls = e.cls
      .filter((x, i, a) => !(x.j === 0 && a.some((y, k) => k !== i && y.fase === x.fase)))
      .map((x) => [ix(fases, x.fase), x.chave, x.pos, x.pts ?? (x.v * 3 + x.e), x.j, x.v, x.e, x.d, x.gp, x.gc]);
    const art = e.art.map((a) => [nomePublico(a.nome), a.gols, +a.id || 0]);
    return { id: e.id, ano: e.ano, camp: e.camp, div: e.div, cat: e.cat, cls, jogos, art };
  });
  return { geradoEm, fonte: 'https://deveventos.admfutsal.com.br/', gins, times, fases, comps };
}
