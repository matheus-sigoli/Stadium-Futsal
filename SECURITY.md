# Revisão de segurança: site Stadium Futsal

Data: 03/12/2026. Escopo: todo o código desta pasta (`index.html`, `privacidade.html`, `assets/js/*`, `data/stadium.json`, `scripts/sync-fpfs.mjs`, `scripts/lib/fpfs.mjs`, `supabase/peneira.sql`, `vercel.json`, `_headers`).

**Tipo de revisão:** revisão focada, feita pelo mesmo agente que escreveu o código (modo "guidance" da skill security-audit). Não é a auditoria completa de seis fases com caçadores e verificadores independentes. Para uma auditoria independente, peça "/security-audit completo" numa sessão nova, apontando para esta pasta.

## Fronteiras de confiança

| De (menos confiável) | Para | Controle |
| --- | --- | --- |
| HTML/JSON da FPFS (terceiro) | `data/stadium.json` → páginas do site | Parser por regex, IDs só inteiros, teto de 8 MB, trava contra queda de >20% dos jogos; no navegador, todo texto entra por `textContent` |
| Visitante anônimo | Tabela `peneira_inscricoes` (dados de menores) | RLS + GRANT de INSERT só nas colunas do formulário, CHECKs, gatilho de limite, nenhuma leitura para `anon`/`authenticated` |
| Parâmetros da URL (`?cat=&ano=&comp=`) | Estado da página | Categoria validada em lista fechada; ano e campeonato convertidos para número |
| CDN (cdnjs) | Script lottie-web | SRI `sha384` + `crossorigin=anonymous`; versão "light" (sem `eval`) |
| Sites de terceiros | Página embutida | `frame-ancestors 'none'` e `X-Frame-Options: DENY` |

## Achados e correções

Todos corrigidos nesta entrega.

1. **Sync aceitava IDs da API sem validar** (baixo). `id_titulo`, `id_divisao` e `id_evento` iam direto para a URL. Uma resposta adulterada poderia apontar o script para outro caminho do mesmo host. Corrigido com `idSeguro()`: só inteiros positivos.
2. **Sync sem limite de tamanho de resposta** (baixo). Uma resposta enorme poderia esgotar memória da máquina que roda o sync. Corrigido com leitura em fluxo e teto de 8 MB.
3. **Formulário dependeria só do navegador para validar** (alto, se publicado sem o SQL). A anon key é pública, então qualquer pessoa pode chamar a API REST direto. Corrigido no banco (`supabase/peneira.sql`): CHECK em todos os campos, consentimento obrigatório, `id`/`criado_em` fora do alcance do anônimo, nenhum SELECT/UPDATE/DELETE para `anon` e `authenticated`, e limite de 1 envio por WhatsApp a cada 10 min e 40 envios globais a cada 10 min (HTTP 429).
   - **Testado** num Postgres 16 local com os papéis `anon`/`authenticated` simulados: inserção válida passou. Repetição, falta de consentimento, WhatsApp inválido, escolha de `criado_em`, leitura, alteração, exclusão e chamada da função privada foram todas negadas.
4. **Sem cabeçalhos de segurança** (médio). Corrigido com `vercel.json` e `_headers` (Netlify/Cloudflare): CSP restritiva, HSTS, nosniff, Referrer-Policy, Permissions-Policy e COOP. A página foi carregada com essa CSP no Chrome sem nenhuma violação.
5. **Link da súmula em HTTP** (baixo). A federação publica as súmulas em `http://`. O site usa `https://`, conferido: abre o PDF.

## Privacidade (LGPD e ECA)

- Atletas são menores (na maioria): o `data/stadium.json` guarda só **primeiro nome + último sobrenome**. O nome completo existe só na memória do sync e nunca é gravado. Nomes ajustados e fotos ficam em `data/atletas.json`, preenchido pelo clube e **só com autorização escrita**. O site aceita apenas caminhos de foto dentro de `assets/img/atletas/` (validados no `app.js`).
- As súmulas da FPFS (que o site apenas linka) trazem nomes completos; elas são documentos públicos da federação.
- A peneira coleta o mínimo e exige o consentimento do responsável (art. 14). A retenção de 12 meses está no SQL como tarefa `pg_cron` a ativar.
- O site não tem cookies, analytics nem fontes de terceiros (fontes servidas do próprio domínio).

## O que falta você fazer (fora do código)

- Trocar `https://SEU-PROJETO.supabase.co` no `connect-src` da CSP (em `vercel.json` e `_headers`) pela URL real do Supabase.
- Rodar `supabase/peneira.sql` no projeto e ativar o `pg_cron` para a retenção.
- **Nunca** colocar a `service_role` key em `assets/js/config.js`; só a anon key.
- Revisar o texto de `privacidade.html` com a diretoria (canal de contato para pedidos de exclusão).
- Modo de fallback por WhatsApp (sem Supabase): os dados vão na URL do `wa.me` e ficam no histórico do navegador de quem preenche. É aceitável como provisório; prefira o Supabase.

## Riscos aceitos

- `style-src-attr 'unsafe-inline'`: necessário porque o lottie-web e as barras de artilharia definem estilos via JavaScript. Não abre execução de script.
- Honeypot e intervalo de 30 s no formulário só funcionam no navegador; a proteção real é a do banco.
