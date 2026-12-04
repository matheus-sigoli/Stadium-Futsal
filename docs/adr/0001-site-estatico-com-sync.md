# ADR 0001: site estático com sincronização a partir da FPFS

Status: aceito (03/12/2026)

## Contexto
Os resultados oficiais estão na Súmula Online da FPFS, que não tem API pública documentada e não permite CORS. O clube não tem equipe técnica para manter um servidor.

## Decisão
HTML, CSS e JavaScript puros, sem framework e sem build. Os dados ficam em `data/stadium.json`, gerado por `scripts/sync-fpfs.mjs` (Node 18+, zero dependências), que lê as mesmas rotas que o site da FPFS usa (`/api/get_titulos`, `get_divisoes`, `get_categorias` e as páginas `/evento/{id}`). Deploy em hospedagem estática (Vercel, Netlify ou Cloudflare Pages).

## Consequências
- Custo zero e superfície de ataque mínima; nada roda no servidor.
- Os resultados só mudam quando alguém roda o sync (manual ou por agendamento, como GitHub Actions semanal).
- Se a FPFS mudar o HTML, o sync aborta em vez de apagar dados: a trava compara o número de jogos com o arquivo atual.
- Alternativas descartadas: Next.js + Supabase com painel (mais manutenção do que o clube precisa agora) e JSON editado à mão (sujeito a erro).
