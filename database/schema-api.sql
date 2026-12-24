-- ============================================================
-- Hoje Vai — API pessoal pro Muse (estilo MyDinDin) · 24/12/2026
--
-- Token pessoal (formato hv_...) gerado em Configurações, mostrado
-- UMA única vez. No banco fica só o hash SHA-256 (hex) — vazar a
-- tabela não vaza token utilizável. A Edge Function
-- supabase/functions/api autentica por Bearer, confere o hash via
-- service_role e age como o dono do token, respeitando os grupos
-- dele (nunca enxerga tarefa de grupo do qual não é membro).
-- Sem endpoint de DELETE de propósito: excluir só com confirmação
-- do Davi, fora da API.
--
-- Idempotente e SEM drops: não deve pedir confirmação destrutiva
-- no SQL Editor. Colar inteiro e rodar.
-- ============================================================

create table if not exists public.api_tokens (
  id uuid primary key default uuid_generate_v4(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  nome text not null default 'Muse'
    check (char_length(trim(nome)) between 1 and 60),
  -- SHA-256 hex (64 chars) do token hv_... — o token em si nunca é salvo
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  ultimo_uso timestamptz,
  revogado_em timestamptz,
  criado_em timestamptz not null default timezone('utc'::text, now())
);

create index if not exists api_tokens_usuario_idx
  on public.api_tokens (usuario_id, criado_em desc);

alter table public.api_tokens enable row level security;

-- Só o dono gerencia os próprios tokens (gerar/listar/revogar na UI).
-- A Edge Function usa service_role (ignora RLS) e confere o hash.
-- Policies idempotentes via DO block (create policy não tem if not exists).
do $$
begin
  if not exists (select 1 from pg_policies
                  where schemaname = 'public' and tablename = 'api_tokens'
                    and policyname = 'api_tokens_select') then
    create policy "api_tokens_select" on public.api_tokens
      for select using (usuario_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies
                  where schemaname = 'public' and tablename = 'api_tokens'
                    and policyname = 'api_tokens_insert') then
    create policy "api_tokens_insert" on public.api_tokens
      for insert with check (usuario_id = auth.uid() and revogado_em is null);
  end if;
  if not exists (select 1 from pg_policies
                  where schemaname = 'public' and tablename = 'api_tokens'
                    and policyname = 'api_tokens_update') then
    -- Revogar = update de revogado_em; hash/dono não mudam (trigger abaixo)
    create policy "api_tokens_update" on public.api_tokens
      for update using (usuario_id = auth.uid())
      with check (usuario_id = auth.uid());
  end if;
  -- Sem policy de delete: token revogado fica como histórico.
end $$;

-- Dono e hash são imutáveis; ultimo_uso só a Edge Function (service_role)
-- atualiza — usuário logado não forja uso nem des-revoga.
create or replace function public.api_tokens_proteger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.usuario_id is distinct from old.usuario_id
     or new.token_hash is distinct from old.token_hash then
    raise exception 'usuario_id/token_hash não podem ser alterados';
  end if;
  if auth.uid() is not null then
    if new.ultimo_uso is distinct from old.ultimo_uso then
      raise exception 'ultimo_uso é só da API';
    end if;
    if old.revogado_em is not null and new.revogado_em is distinct from old.revogado_em then
      raise exception 'Token revogado não volta — gera um novo 🙂';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists api_tokens_proteger on public.api_tokens;
create trigger api_tokens_proteger
  before update on public.api_tokens
  for each row execute procedure public.api_tokens_proteger();
