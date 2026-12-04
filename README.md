# Site do Stadium Futsal

Site estático do Stadium Futsal (Osasco, SP) com resultados, artilharia, campanhas e peneira. Os dados vêm da Súmula Online da Federação Paulista de Futsal.

## Estrutura

```
index.html              página única: abertura, última rodada, resultados, artilharia, campanhas, clube, peneira
privacidade.html        política de privacidade (revisar com a diretoria)
data/stadium.json       dados compactos gerados pelo sync (não editar à mão)
data/atletas.json       nomes e fotos autorizados dos atletas (editar à mão ou via scripts/fotos.mjs)
assets/css/site.css     estilos (tokens no topo)
assets/js/config.js     contatos, temporada da peneira e Supabase: EDITE AQUI
assets/js/app.js        renderização (todo texto via textContent)
assets/js/peneira.js    formulário da peneira
assets/lottie/*.json    animações (geradas por scripts/lottie/gerar.py)
scripts/sync-fpfs.mjs   atualiza data/stadium.json a partir da FPFS (inclui a classificação geral da Copa União)
scripts/fotos.mjs       coloca fotos de atletas no site
supabase/peneira.sql    tabela e regras de segurança da peneira
vercel.json, _headers   cabeçalhos de segurança (CSP etc.)
docs/                   glossário e decisões (ADRs)
SECURITY.md             revisão de segurança
```

## Rodar localmente

Qualquer servidor estático serve. Abrir o `index.html` direto do disco não funciona, porque o navegador bloqueia o `fetch` do JSON.

```bash
npx serve .            # ou: python -m http.server 8080
```

## Atualizar os resultados

```bash
node scripts/sync-fpfs.mjs          # 2024 até o ano atual
node scripts/sync-fpfs.mjs --dry    # só mostra o resumo
```

O script procura o Stadium em todas as categorias da FPFS, grava só **nome e sobrenome** dos atletas e aborta se vier muito menos jogo do que já existe (proteção contra mudança no site da federação). Rode uma vez por semana, ou agende isso no GitHub Actions.

As **Campanhas** são calculadas sozinhas a partir da classificação: finais, chaves Ouro, Prata e Bronze, e posições.

## Antes de publicar

1. `assets/js/config.js`: preencha Instagram, WhatsApp e e-mail do clube (vazio = escondido).
2. Peneira: crie um projeto Supabase, rode `supabase/peneira.sql`, coloque a URL e a **anon key** em `config.js` (nunca a `service_role`).
3. Troque `https://SEU-PROJETO.supabase.co` na CSP de `vercel.json` e `_headers`.
4. Revise `privacidade.html` e os textos de "O clube" com a diretoria.
5. Fotos de atletas só com autorização escrita dos responsáveis (ver `docs/adr/0002`).

## Fotos e nomes dos atletas

1. Junte as fotos numa pasta, com o nome do atleta como aparece no site: `Matheus Sigoli.jpg`, `Marcello Camargo.png`. Se houver dois atletas com o mesmo nome, use o ID da FPFS: `159892.jpg`.
2. Rode `node scripts/fotos.mjs "C:\caminho\da\pasta"`. Ele copia as fotos para `assets/img/atletas/`, atualiza `data/atletas.json` e lista o que não conseguiu casar.
3. Se `npm i sharp` estiver instalado, as fotos saem recortadas em 480×600 (.webp). Sem ele, use fotos de até 600 px.

Para trocar só o nome exibido, edite `data/atletas.json` (chave = ID da FPFS). Fotos só com autorização: do responsável, se o atleta for menor, ou do próprio atleta, se for maior.

## Animações

```bash
python3 scripts/lottie/gerar.py
```

As animações tocam com lottie-web 5.13.0 (versão light, com SRI) carregado do cdnjs. Se o CDN falhar, o site funciona igual, só sem animação. Quem pede menos movimento no sistema não vê nenhuma.
