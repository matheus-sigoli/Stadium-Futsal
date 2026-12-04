#!/usr/bin/env node
// Atualiza data/stadium.json com os dados públicos da Súmula Online da FPFS.
//
//   node scripts/sync-fpfs.mjs              # temporadas 2024 até o ano atual
//   node scripts/sync-fpfs.mjs --desde 2025 # a partir de 2025
//   node scripts/sync-fpfs.mjs --dry        # mostra o resumo e não grava
//
// Requer Node 18+ (fetch nativo). Nenhuma dependência externa.

import { writeFile, readFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { CLUBE, text, parseClassificacao, parseJogos, parseArtilharia, parseCopaGeral, compactar } from './lib/fpfs.mjs';

const BASE = 'https://deveventos.admfutsal.com.br';
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESTINO = join(RAIZ, 'data', 'stadium.json');

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const force = args.includes('--force');
const desde = Number(args[args.indexOf('--desde') + 1]) || 2024;
const ate = new Date().getFullYear();

// Nomes curtos para os títulos que a FPFS devolve com espaços/caixa alta.
const NOME_CAMP = {
  'Metropolitano - Masculino': 'Metropolitano',
  'COPA UNIÃO': 'Copa União',
  'COPA INCENTIVO': 'Copa Incentivo',
};
const nomeCamp = (n) => NOME_CAMP[n.trim()] ?? n.trim();

const LIMITE_BYTES = 8 * 1024 * 1024;
async function lerComLimite(resposta, limite) {
  const leitor = resposta.body.getReader();
  const partes = []; let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > limite) { await leitor.cancel(); throw new Error('Resposta grande demais da FPFS; sync abortado.'); }
    partes.push(value);
  }
  return new TextDecoder('utf-8').decode(Buffer.concat(partes));
}

// Só inteiros positivos viram parte de URL (evita caminhos inesperados vindos da API).
const idSeguro = (v) => { const n = Number(v); if (!Number.isSafeInteger(n) || n <= 0) throw new Error(`ID inválido da API: ${String(v).slice(0, 20)}`); return n; };

async function get(path, tipo = 'text', tentativas = 3) {
  for (let i = 1; ; i++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 20000);
    try {
      const r = await fetch(BASE + path, { signal: ctrl.signal, headers: { 'User-Agent': 'stadium-futsal-site-sync/1.0' } });
      if (!r.ok) throw new Error(`HTTP ${r.status} em ${path}`);
      // Teto de tamanho: uma resposta anormal não derruba nem enche o processo.
      const corpo = await lerComLimite(r, LIMITE_BYTES);
      return tipo === 'json' ? JSON.parse(corpo) : corpo;
    } catch (e) {
      if (i >= tentativas) throw e;
      await new Promise((ok) => setTimeout(ok, 800 * i));
    } finally {
      clearTimeout(t);
    }
  }
}

// Executa no máximo `n` promessas por vez (gentil com o servidor da federação).
async function pool(itens, n, fn) {
  const out = new Array(itens.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < itens.length) { const k = i++; out[k] = await fn(itens[k], k); }
  }));
  return out;
}

async function descobrirEventos() {
  const eventos = [];
  for (let ano = desde; ano <= ate; ano++) {
    const { titulos = [] } = await get(`/api/get_titulos/${ano}`, 'json');
    for (const t of titulos) {
      const idT = idSeguro(t.id_titulo);
      const { divisoes = [] } = await get(`/api/get_divisoes/${ano}/${idT}`, 'json');
      for (const d of divisoes) {
        const idD = idSeguro(d.id_divisao);
        const cats = await get(`/api/get_categorias/${ano}/${idT}/${idD}`, 'json');
        if (!Array.isArray(cats)) continue;
        for (const c of cats) {
          if (c.categoria?.feminino) continue;
          eventos.push({ id: idSeguro(c.id_evento), ano, camp: nomeCamp(t.nome), div: d.nome.trim(), cat: c.categoria?.nome?.trim() });
        }
      }
    }
  }
  return eventos;
}

async function main() {
  console.log(`Buscando competições ${desde}–${ate}…`);
  const todos = await descobrirEventos();
  console.log(`${todos.length} categorias encontradas. Procurando o Stadium…`);

  const extraidos = await pool(todos, 4, async (e) => {
    const cls = await get(`/evento/${e.id}`);
    if (!CLUBE.test(cls)) return null;
    const [jogos, art] = await Promise.all([get(`/evento/${e.id}/jogos`), get(`/evento/${e.id}/artilharia`)]);
    const cat = e.cat || text(cls.match(/Categoria\s+(Sub-\d+)/)?.[1]);
    return { ...e, cat, cls: parseClassificacao(cls), jogos: parseJogos(jogos), art: parseArtilharia(art) };
  });
  const eventos = extraidos.filter(Boolean).sort((a, b) => a.ano - b.ano || a.camp.localeCompare(b.camp) || a.cat.localeCompare(b.cat, 'pt', { numeric: true }));

  const dados = compactar(eventos, new Date().toISOString().slice(0, 10));
  for (const c of dados.comps) c.art.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt'));

  // Copa União: classificação geral do clube (soma das categorias) da temporada mais recente.
  const recente = eventos.filter((e) => e.camp === 'Copa União').sort((a, b) => b.ano - a.ano)[0];
  if (recente) {
    for (const div of ['unica', 'a3']) {
      const html = await get(`/evento/classificacao-copa-uniao-${div}/${recente.id}`).catch(() => '');
      const tabela = parseCopaGeral(html);
      if (tabela.some((r) => CLUBE.test(r[1]))) {
        dados.copaGeral = { ano: recente.ano, divisao: div === 'a3' ? 'A3' : 'Única', titulo: 'Classificação geral da Copa União', fonte: `/evento/classificacao-copa-uniao-${div}/`, tabela };
        break;
      }
    }
  }

  const nJogos = dados.comps.reduce((s, c) => s + c.jogos.length, 0);
  console.log(`Stadium em ${dados.comps.length} competições, ${nJogos} jogos.`);

  // Trava de segurança: se a federação mudar o HTML e o parser vier vazio,
  // não sobrescreve os dados bons que já estão no site.
  try {
    const atual = JSON.parse(await readFile(DESTINO, 'utf8'));
    const antes = atual.comps.reduce((s, c) => s + c.jogos.length, 0);
    if (!force && nJogos < antes * 0.8) {
      console.error(`Abortado: ${nJogos} jogos agora contra ${antes} no arquivo atual. Confira o parser ou use --force.`);
      process.exit(2);
    }
  } catch { /* primeiro sync */ }

  if (dry) return console.log('--dry: nada foi gravado.');
  const tmp = DESTINO + '.tmp';
  await writeFile(tmp, JSON.stringify(dados));
  await rename(tmp, DESTINO);
  console.log(`Gravado em ${DESTINO}`);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
