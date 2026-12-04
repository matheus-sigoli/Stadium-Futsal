// Utilitários sem dependências. Todo texto vindo dos dados entra via textContent.

/** Cria um elemento. Filhos string viram nós de texto (nunca HTML). */
export function h(tag, attrs = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const f of filhos.flat()) if (f != null && f !== false) el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return el;
}

const MANTER = new Set(['FC', 'EC', 'SE', 'AD', 'ADC', 'AA', 'CA', 'CR', 'APM', 'AAF', 'CFAF', 'ACAP', 'SEMELP', 'LAIFS', 'SEL', 'EVY', 'LISFUTS', 'JRS', 'B', 'II', 'III', 'CTC', 'CIEF', 'SESC', 'CIE', 'AABB', 'SP', 'MX7', 'AEC', 'DR']);
const MINUSC = new Set(['DE', 'DA', 'DO', 'DOS', 'DAS', 'E']);

/** "GINÁSIO DO CTC VILA EMA" → "Ginásio do CTC Vila Ema" */
export function nomeBonito(s) {
  return String(s || '').split(/(\s+|\/|-)/).map((w, i) => {
    const up = w.toUpperCase();
    if (!/\p{L}/u.test(w)) return w;
    if (MANTER.has(up.replace(/\./g, '')) || /\d/.test(w) || /\.\p{L}/u.test(w)) return up;
    if (i > 0 && MINUSC.has(up)) return w.toLowerCase();
    return w.toLowerCase().replace(/^(\(?)(\p{L})/u, (m, a, b) => a + b.toUpperCase());
  }).join('');
}

const fmtData = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const fmtLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const dataCurta = (iso) => fmtData.format(new Date(iso + 'T12:00:00Z'));
export const dataLonga = (iso) => { const s = fmtLonga.format(new Date(iso + 'T12:00:00Z')); return s.charAt(0).toUpperCase() + s.slice(1); };
export const reduzMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Toca uma animação Lottie se a biblioteca carregou e o usuário aceita movimento. */
export function lottie(container, arquivo, opcoes = {}) {
  if (!container || !window.lottie || reduzMovimento()) return null;
  try {
    return window.lottie.loadAnimation({ container, renderer: 'svg', loop: false, autoplay: true, path: `assets/lottie/${arquivo}.json`, rendererSettings: { progressiveLoad: true }, ...opcoes });
  } catch { return null; }
}

/** Revela os blocos .revela uma vez, quando entram na tela. */
export function observarEntradas(raiz = document) {
  const alvos = raiz.querySelectorAll('.revela:not(.visivel), .ranking:not(.visivel)');
  if (!('IntersectionObserver' in window)) { alvos.forEach((a) => a.classList.add('visivel')); return; }
  const io = new IntersectionObserver((ents) => {
    for (const e of ents) if (e.isIntersecting) { e.target.classList.add('visivel'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -10% 0px' });
  alvos.forEach((a) => io.observe(a));
}
