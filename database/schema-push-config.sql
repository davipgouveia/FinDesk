-- Hoje Vai — configuração do push gerada pelo próprio servidor.
--
-- A tabela push_config guarda o par VAPID e o segredo do cron,
-- gerados uma única vez pela rota POST /setup-push da Edge
-- Function `api` (autenticada pelo token pessoal hv_). Ninguém
-- gera nem cola chave na mão: a privada nasce no servidor e só
-- a service_role alcança esta tabela (RLS ligado, sem policies,
-- grants revogados de anon/authenticated).
--
-- Idempotente: pode rodar de novo sem apagar a configuração.

create table if not exists public.push_config (
  id int primary key check (id = 1),
  vapid_publica text not null,
  vapid_privada text not null,
  cron_secret text not null,
  criado_em timestamptz not null default now()
);

alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;

-- Agendamento (pg_cron + pg_net): o job chama esta função, que lê
-- o segredo da tabela na hora — o segredo nunca fica escrito no
-- comando do cron.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.disparar_push(tipo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  segredo text;
begin
  select cron_secret into segredo from public.push_config where id = 1;
  if segredo is null then
    return;
  end if;
  perform net.http_post(
    url := 'https://nklmfipaarlrqeocgcsl.supabase.co/functions/v1/enviar-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', segredo),
    body := jsonb_build_object('tipo', tipo));
end;
$$;

revoke all on function public.disparar_push(text) from public, anon, authenticated;

-- Lembrete na hora da tarefa: a cada minuto.
select cron.schedule(
  'hoje-vai-lembretes', '* * * * *',
  $$ select public.disparar_push('lembretes') $$);

-- Resumo da manhã: 07:00 BRT = 10:00 UTC.
select cron.schedule(
  'hoje-vai-resumo', '0 10 * * *',
  $$ select public.disparar_push('resumo') $$);
