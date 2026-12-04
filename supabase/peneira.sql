-- Inscrições da peneira do Stadium Futsal.
-- Rode no SQL Editor do Supabase (ou como migração). Idempotente onde possível.
--
-- Modelo de ameaça: a anon key fica no navegador e qualquer pessoa pode chamar a
-- API REST direto, sem passar pelo formulário. Por isso TODA regra vale aqui no
-- banco: o visitante anônimo só INSERE; nunca lê, altera ou apaga. Os dados são
-- de menores de idade (LGPD art. 14): leitura só pela diretoria, no painel do
-- Supabase ou com a service_role key, que NUNCA vai para o site.

create table if not exists public.peneira_inscricoes (
  id             bigint generated always as identity primary key,
  criado_em      timestamptz not null default now(),
  atleta         text not null check (char_length(atleta) between 5 and 80 and atleta ~ '\S+\s+\S+'),
  ano_nascimento smallint not null check (ano_nascimento between 2000 and 2030),
  categoria      text not null check (categoria in ('Sub-12', 'Sub-14', 'Sub-16', 'Sub-18')),
  posicao        text check (posicao in ('Goleiro', 'Fixo', 'Ala', 'Pivô')),
  responsavel    text not null check (char_length(responsavel) between 3 and 80),
  whatsapp       text not null check (whatsapp ~ '^[1-9][0-9]9?[0-9]{8}$'),
  observacao     text check (char_length(observacao) <= 400),
  consentimento  boolean not null check (consentimento is true)
);

comment on table public.peneira_inscricoes is 'Peneira: dados de menores. Anônimo só insere (RLS). Retenção: 12 meses.';

create index if not exists peneira_whatsapp_criado_idx on public.peneira_inscricoes (whatsapp, criado_em desc);
create index if not exists peneira_criado_idx on public.peneira_inscricoes (criado_em desc);

-- RLS ligado.
alter table public.peneira_inscricoes enable row level security;
-- (sem FORCE: o dono da tabela, usado pelo gatilho de limite, precisa enxergar as linhas)

-- Privilégios mínimos: tira tudo e devolve só INSERT nas colunas do formulário.
-- (id e criado_em ficam com o banco; ninguém anônimo escolhe esses valores.)
revoke all on public.peneira_inscricoes from anon, authenticated;
grant insert (atleta, ano_nascimento, categoria, posicao, responsavel, whatsapp, observacao, consentimento)
  on public.peneira_inscricoes to anon;

drop policy if exists peneira_insere_anon on public.peneira_inscricoes;
create policy peneira_insere_anon on public.peneira_inscricoes
  for insert to anon
  with check (consentimento is true);
-- Sem policy de SELECT/UPDATE/DELETE: com RLS forçado, isso nega tudo ao anon.

-- Limite de abuso. Roda como dono da função (security definer) porque o anon
-- não pode ler a tabela; search_path vazio evita sequestro de nomes.
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create or replace function privado.peneira_limite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- mesmo WhatsApp: 1 inscrição a cada 10 minutos
  if exists (
    select 1 from public.peneira_inscricoes
    where whatsapp = new.whatsapp and criado_em > now() - interval '10 minutes'
  ) then
    raise exception 'Inscrição repetida' using errcode = 'PT429';
  end if;
  -- teto global: 40 inscrições a cada 10 minutos (contém robôs)
  if (select count(*) from public.peneira_inscricoes where criado_em > now() - interval '10 minutes') >= 40 then
    raise exception 'Muitas inscrições agora' using errcode = 'PT429';
  end if;
  -- normaliza espaços
  new.atleta := btrim(regexp_replace(new.atleta, '\s+', ' ', 'g'));
  new.responsavel := btrim(regexp_replace(new.responsavel, '\s+', ' ', 'g'));
  return new;
end;
$$;
revoke all on function privado.peneira_limite() from public, anon, authenticated;

drop trigger if exists peneira_limite on public.peneira_inscricoes;
create trigger peneira_limite
  before insert on public.peneira_inscricoes
  for each row execute function privado.peneira_limite();

-- Retenção de 12 meses (prometida na política de privacidade).
-- Requer a extensão pg_cron (Database > Extensions). Descomente depois de ativar:
-- select cron.schedule('peneira-retencao', '15 3 * * *',
--   $$delete from public.peneira_inscricoes where criado_em < now() - interval '12 months'$$);

-- Testes rápidos (rode como anon no SQL Editor: "set role anon;" … "reset role;"):
--   set role anon;
--   select * from public.peneira_inscricoes;            -- deve falhar: permission denied
--   insert into public.peneira_inscricoes (atleta, ano_nascimento, categoria, responsavel, whatsapp, consentimento)
--     values ('Teste Silva', 2014, 'Sub-14', 'Resp Teste', '11912345678', true);  -- ok
--   update public.peneira_inscricoes set atleta = 'x';  -- deve falhar
--   reset role;
