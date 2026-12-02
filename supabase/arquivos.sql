-- Tabela única do hub: um JSON por caminho (ex.: distribuidor/estado.json). Rodar uma vez no SQL Editor do Supabase.
create table if not exists public.arquivos (
  caminho    text primary key,
  conteudo   text not null,
  etag       text not null,
  atualizado timestamptz not null default now()
);
-- Só o servidor (chave secreta) lê e grava: RLS ligado e nenhuma política para o público.
alter table public.arquivos enable row level security;
revoke all on public.arquivos from anon, authenticated;
