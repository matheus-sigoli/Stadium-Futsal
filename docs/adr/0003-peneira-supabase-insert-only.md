# ADR 0003: peneira grava no Supabase com permissão só de inserção

Status: aceito (03/12/2026)

## Contexto
A peneira coleta dados de menores e do responsável. Um site estático não tem servidor para receber o formulário.

## Decisão
O formulário envia direto para a API REST do Supabase com a anon key (pública). Toda a segurança fica no banco: RLS, GRANT de INSERT só nas colunas do formulário, CHECKs, gatilho de limite (`supabase/peneira.sql`). Ninguém lê pelo site; a diretoria lê no painel do Supabase. Sem Supabase configurado, o formulário abre o WhatsApp do clube com a mensagem pronta. Sem nenhum dos dois, ele avisa que as inscrições não estão abertas.

## Consequências
- Nenhum servidor próprio para manter.
- A anon key exposta não dá acesso de leitura (testado em Postgres local).
- Retenção de 12 meses depende de ativar o `pg_cron`.
