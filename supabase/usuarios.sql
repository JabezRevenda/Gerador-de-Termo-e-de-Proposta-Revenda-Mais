-- Usuários do Hub Comercial (login e permissões). Rodar uma vez no SQL Editor do Supabase; pode rodar de novo sem estragar nada.
-- A senha nunca fica aqui: só o hash (scrypt), feito pelo servidor. O link de primeiro acesso também só como hash (sha256).
-- Depois, para criar o primeiro administrador, rode supabase/primeiro-admin.sql.
create table if not exists public.usuarios (
  id              uuid primary key default gen_random_uuid(),
  email           text not null unique check (email = lower(email)),
  nome            text not null default '',
  fone            text not null default '',
  papel           text not null default 'personalizado' check (papel in ('admin', 'gestor', 'consultor', 'externo', 'sdr', 'personalizado')),
  permissoes      text[] not null default '{}',
  ativo           boolean not null default true,
  senha_hash      text,                      -- null até a pessoa criar a senha pelo link de acesso
  convite_hash    text unique,               -- sha256 do código do link de acesso (primeiro acesso ou "esqueci a senha")
  convite_expira  timestamptz,
  sessao_versao   integer not null default 1, -- muda ao trocar a senha ou desativar: derruba as sessões abertas
  falhas          integer not null default 0, -- senhas erradas seguidas
  bloqueado_ate   timestamptz,
  ultimo_acesso   timestamptz,
  criado_em       timestamptz not null default now(),
  criado_por      text not null default '',
  atualizado_em   timestamptz not null default now()
);

-- Tabela de antes do papel Consultor externo: aceita o papel novo (consultor = Consultor interno)
alter table public.usuarios drop constraint if exists usuarios_papel_check;
alter table public.usuarios add constraint usuarios_papel_check check (papel in ('admin', 'gestor', 'consultor', 'externo', 'sdr', 'personalizado'));

-- Só o servidor (chave secreta) lê e grava: RLS ligado e nenhuma política para o público, como na tabela "arquivos".
alter table public.usuarios enable row level security;
revoke all on public.usuarios from anon, authenticated;
