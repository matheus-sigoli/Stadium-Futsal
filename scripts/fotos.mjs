#!/usr/bin/env node
// Coloca as fotos dos atletas no site.
//
//   node scripts/fotos.mjs "C:\caminho\da\pasta\Fotos"
//
// Nomeie cada arquivo com o nome do atleta como aparece no site
// ("Matheus Sigoli.jpg", "Marcello Camargo.png") ou com o ID da FPFS
// ("159892.jpg"). Aceita .jpg, .jpeg, .png e .webp. Se o pacote "sharp"
// estiver instalado (npm i sharp), a foto é recortada em 480×600 e salva em
// .webp; sem ele, o arquivo é copiado como está (prefira fotos de até 600 px).
//
// Só use fotos com autorização: do responsável legal, se o atleta for menor
// de idade, ou do próprio atleta, se for maior.

import { readdir, readFile, writeFile, copyFile, mkdir, stat, rename } from 'node:fs/promises';
import { join, extname, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DADOS = join(RAIZ, 'data', 'stadium.json');
const ATLETAS = join(RAIZ, 'data', 'atletas.json');
const DESTINO = join(RAIZ, 'assets', 'img', 'atletas');
const EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MAX_BYTES = 10 * 1024 * 1024;

const chave = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function main() {
  const pasta = process.argv[2];
  if (!pasta) { console.error('Uso: node scripts/fotos.mjs "<pasta com as fotos>"'); process.exit(1); }

  const dados = JSON.parse(await readFile(DADOS, 'utf8'));
  const cad = JSON.parse(await readFile(ATLETAS, 'utf8'));
  cad.atletas ||= {};

  // Índice nome → IDs (nomes do sync e nomes já ajustados no atletas.json)
  const porNome = new Map();
  const add = (nome, id) => { const k = chave(nome); if (!k || !id) return; const s = porNome.get(k) || new Set(); s.add(String(id)); porNome.set(k, s); };
  const nomeSync = {};
  for (const c of dados.comps) for (const [nome, , id] of c.art) { add(nome, id); nomeSync[id] ||= nome; }
  for (const [id, a] of Object.entries(cad.atletas)) if (a.nome) add(a.nome, id);

  let sharp = null;
  try { sharp = (await import('sharp')).default; } catch { /* opcional */ }
  await mkdir(DESTINO, { recursive: true });

  const feitos = [], problemas = [];
  for (const arq of await readdir(pasta)) {
    const ext = extname(arq).toLowerCase();
    if (!EXT.has(ext)) continue;
    const origem = join(pasta, arq);
    const info = await stat(origem);
    if (!info.isFile() || info.size > MAX_BYTES) { problemas.push(`${arq}: não é arquivo ou passa de 10 MB`); continue; }

    const nomeArq = basename(arq, extname(arq)).trim();
    let ids = /^\d+$/.test(nomeArq) ? new Set([nomeArq]) : porNome.get(chave(nomeArq)) || new Set();
    if (ids.size === 0) { problemas.push(`${arq}: nenhum atleta com esse nome nos dados (use o ID da FPFS no nome do arquivo)`); continue; }
    if (ids.size > 1) { problemas.push(`${arq}: mais de um atleta com esse nome (IDs ${[...ids].join(', ')}); renomeie para o ID`); continue; }
    const id = [...ids][0];
    if (!nomeSync[id] && !cad.atletas[id]) { problemas.push(`${arq}: ID ${id} não aparece nos dados do Stadium`); continue; }

    let final;
    if (sharp) {
      final = `${id}.webp`;
      await sharp(origem).rotate().resize(480, 600, { fit: 'cover', position: 'attention' }).webp({ quality: 82 }).toFile(join(DESTINO, final));
    } else {
      final = `${id}${ext === '.jpeg' ? '.jpg' : ext}`;
      await copyFile(origem, join(DESTINO, final));
    }
    const atual = cad.atletas[id] || {};
    cad.atletas[id] = { nome: atual.nome || nomeSync[id], foto: `assets/img/atletas/${final}` };
    feitos.push(`${cad.atletas[id].nome} (${id}) ← ${arq}`);
  }

  const tmp = ATLETAS + '.tmp';
  await writeFile(tmp, JSON.stringify(cad, null, 2) + '\n');
  await rename(tmp, ATLETAS);

  console.log(`${feitos.length} foto(s) adicionada(s)${sharp ? '' : ' (sem sharp: copiadas sem redimensionar)'}:`);
  for (const f of feitos) console.log('  ✓', f);
  if (problemas.length) { console.log(`\n${problemas.length} arquivo(s) ignorado(s):`); for (const p of problemas) console.log('  ✗', p); }
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
