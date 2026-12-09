-- Consultor interno e Consultor externo: papéis fixos no lugar do "Personalizado" dos externos.
-- Rodar uma vez no SQL Editor do Supabase (o arquivo inteiro); pode rodar de novo sem estragar nada.
--   Consultor interno (papel 'consultor'): Hub, Calculadora, Processos e o básico do Distribuidor (ver e atualizar leads).
--   Consultor externo (papel 'externo'):  Hub, Calculadora e Processos, sem o Distribuidor.
-- O papel também diz o público dos avisos das diretrizes (internos, externos, SDRs; liderança recebe tudo).
-- Administrador, gestor e SDR não mudam. Ninguém perde acesso que já tinha, a não ser o Distribuidor do externo (que já não tem).

-- 1) A tabela aceita o papel novo
alter table public.usuarios drop constraint if exists usuarios_papel_check;
alter table public.usuarios add constraint usuarios_papel_check check (papel in ('admin', 'gestor', 'consultor', 'externo', 'sdr', 'personalizado'));

-- 2) Os internos, pelo primeiro nome (sem acento): Leo, Andrey, Bianca, Renatha, Thyago, Ramon, Malu e Jabez.
--    "Leonardo" conta como Leo e "Maria Lúcia/Luiza/Luísa" como Malu: confira na lista do passo 4.
create or replace function pg_temp.sem_acento(t text) returns text language sql immutable as
  $$ select translate(lower(trim(coalesce(t, ''))), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') $$;
create or replace function pg_temp.interno(nome text) returns boolean language sql immutable as $$
  select split_part(pg_temp.sem_acento(nome), ' ', 1) in ('leo', 'leonardo', 'andrey', 'bianca', 'renatha', 'thyago', 'ramon', 'malu', 'jabez')
      or pg_temp.sem_acento(nome) like 'maria lucia%' or pg_temp.sem_acento(nome) like 'maria luiza%' or pg_temp.sem_acento(nome) like 'maria luisa%' $$;

update public.usuarios
   set papel = 'consultor',
       permissoes = array(select distinct p from unnest(permissoes || '{hub.renovacao,hub.crm,hub.propostas,hub.termoIa,hub.controle,calculadora,processos,distribuidor,distribuidor.editar}'::text[]) p order by p),
       atualizado_em = now()
 where papel in ('consultor', 'externo', 'personalizado') and pg_temp.interno(nome);

-- 3) Os externos: quem está como Personalizado, usa o Hub e não tem nada do Distribuidor
update public.usuarios
   set papel = 'externo',
       permissoes = array(select distinct p from unnest(permissoes || '{hub.renovacao,hub.crm,hub.propostas,hub.termoIa,hub.controle,calculadora,processos}'::text[]) p where p not like 'distribuidor%' order by p),
       atualizado_em = now()
 where papel = 'personalizado' and not pg_temp.interno(nome)
   and not (permissoes && '{distribuidor,distribuidor.editar,distribuidor.distribuir,distribuidor.gestao,distribuidor.proximo}'::text[])
   and permissoes && '{hub.renovacao,hub.crm,hub.propostas,hub.termoIa,hub.controle}'::text[];

-- 4) Confira: os consultores e quem ficou como Personalizado. O que tiver aviso em "conferir", ajuste em /usuarios.
select nome, email,
       case papel when 'consultor' then 'Consultor interno' when 'externo' then 'Consultor externo' else 'Personalizado' end as papel,
       case
         when papel = 'consultor' and not pg_temp.interno(nome) then 'Interno fora da lista: se for externo, troque para Consultor externo em /usuarios'
         when papel = 'externo' and pg_temp.interno(nome) then 'Está na lista dos internos: confira'
         when papel = 'personalizado' then 'Continua Personalizado: confira'
         else ''
       end as conferir
  from public.usuarios
 where papel in ('consultor', 'externo', 'personalizado') and ativo
 order by papel, nome;
