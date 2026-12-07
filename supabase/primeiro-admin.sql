-- Primeiro administrador do Hub Comercial. Rodar depois de supabase/usuarios.sql, no SQL Editor do Supabase.
-- 1. Troque o e-mail e o nome abaixo pelos seus (e-mail em minúsculas).
-- 2. Rode. O resultado é o seu link de primeiro acesso (vale 7 dias): ponha o endereço do site na frente,
--    abra no navegador e crie a sua senha. Ex.: https://seu-site.vercel.app/entrar#convite=...
-- 3. Os outros usuários você cria pela tela Usuários do hub (/usuarios), que gera o link de cada um.
-- Rodar de novo com o mesmo e-mail gera um link novo (serve se você perder o link ou esquecer a senha).
with codigo as (
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') as c
), gravado as (
  insert into public.usuarios (email, nome, papel, convite_hash, convite_expira, criado_por)
  select 'seu.email@revendamais.com.br', 'Seu Nome', 'admin',
         encode(sha256(convert_to(c, 'UTF8')), 'hex'), now() + interval '7 days', 'SQL'
  from codigo
  on conflict (email) do update
    set papel = 'admin', ativo = true, convite_hash = excluded.convite_hash, convite_expira = excluded.convite_expira,
        falhas = 0, bloqueado_ate = null, atualizado_em = now()
  returning email
)
select g.email, '/entrar#convite=' || c.c as link_de_acesso
from gravado g, codigo c;
