-- ============================================================
-- Hoje Vai — migração: grupos estilo MyDinDin (24/12/2026)
--
-- Aplica POR CIMA do schema.sql anterior (tabela `tarefas` já
-- existe no projeto Findesk, vazia). Pra instalação do zero,
-- use só o schema.sql atualizado — não precisa deste arquivo.
--
-- O que muda:
--   * Novas tabelas `grupos` e `grupo_membros`.
--   * `tarefas.grupo_id`: null = tarefa pessoal (só o dono vê);
--     preenchido = tarefa do grupo (só membros veem/editam).
--   * Sai `tarefas.compartilhada`: o conceito "nossa" vira
--     "tarefa de um grupo". Antes, compartilhada era visível pra
--     QUALQUER conta do app (furo); agora só pra membros.
--   * Convite por código curto via RPC `entrar_com_codigo`
--     (security definer): ninguém lista grupos alheios.
--
-- ⚠️ O SQL Editor do Supabase VAI pedir confirmação de
-- "operação destrutiva" ao rodar: é por causa do
-- `drop column compartilhada` e dos `drop policy if exists`
-- abaixo. É esperado e seguro aqui — a tabela está vazia e
-- as policies antigas são substituídas pelas novas neste
-- mesmo script. Pode clicar em "Run this query".
--
-- Idempotente onde dá: rodar de novo não quebra (create if
-- not exists / drop if exists / create or replace).
-- ============================================================

create extension if not exists "uuid-ossp";

-- ------------------------------------------------------------
-- Código de convite: 8 caracteres sem ambíguos (sem 0/O, 1/I/L)
-- ------------------------------------------------------------
create or replace function public.gerar_codigo_convite()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alfabeto constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  codigo text := '';
  i int;
begin
  for i in 1..8 loop
    codigo := codigo || substr(alfabeto, 1 + floor(random() * length(alfabeto))::int, 1);
  end loop;
  return codigo;
end;
$$;

-- ------------------------------------------------------------
-- Grupos e membros
-- ------------------------------------------------------------
create table if not exists public.grupos (
  id uuid primary key default uuid_generate_v4(),
  nome text not null check (char_length(trim(nome)) between 1 and 60),
  criado_por uuid not null references auth.users(id) on delete cascade,
  codigo_convite text not null unique default public.gerar_codigo_convite(),
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create table if not exists public.grupo_membros (
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  papel text not null default 'membro' check (papel in ('dono', 'membro')),
  nome_exibicao text not null check (char_length(trim(nome_exibicao)) between 1 and 60),
  entrou_em timestamp with time zone not null default timezone('utc'::text, now()),
  primary key (grupo_id, usuario_id)
);

create index if not exists grupo_membros_usuario_idx on public.grupo_membros (usuario_id);

-- Tarefa de grupo: grupo_id preenchido. Excluir o grupo apaga
-- as tarefas dele (cascade) — a UI avisa antes de confirmar.
alter table public.tarefas
  add column if not exists grupo_id uuid references public.grupos(id) on delete cascade;

create index if not exists tarefas_grupo_idx on public.tarefas (grupo_id) where grupo_id is not null;

-- Policies antigas dependem da coluna: derruba antes (recriadas no fim).
drop policy if exists "tarefas_select" on public.tarefas;
drop policy if exists "tarefas_update" on public.tarefas;

-- O conceito antigo sai de cena (tabela vazia, migração livre).
alter table public.tarefas drop column if exists compartilhada;
drop index if exists public.tarefas_compartilhada_idx;

-- updated_at de grupos (reaproveita a função do schema anterior)
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$ language plpgsql;

drop trigger if exists grupos_updated_at on public.grupos;
create trigger grupos_updated_at
  before update on public.grupos
  for each row execute procedure public.handle_updated_at();

-- ------------------------------------------------------------
-- Funções de apoio pra RLS (security definer = sem recursão:
-- a policy de grupo_membros NÃO consulta grupo_membros direto)
-- ------------------------------------------------------------
create or replace function public.eh_membro(p_grupo_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.grupo_membros
    where grupo_id = p_grupo_id and usuario_id = auth.uid()
  );
$$;

create or replace function public.eh_dono_grupo(p_grupo_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.grupo_membros
    where grupo_id = p_grupo_id and usuario_id = auth.uid() and papel = 'dono'
  );
$$;

-- ------------------------------------------------------------
-- RPCs: criar grupo, entrar por código, trocar o código.
-- São o ÚNICO caminho de escrita em grupos/grupo_membros
-- (além de sair/remover/excluir, via policies abaixo) —
-- assim ninguém se promove a dono nem entra sem convite.
-- ------------------------------------------------------------
create or replace function public.criar_grupo(p_nome text, p_nome_exibicao text)
returns public.grupos
language plpgsql
security definer
set search_path = public
as $$
declare
  v_grupo public.grupos;
  v_tentativas int := 0;
begin
  if auth.uid() is null then
    raise exception 'Não autenticado';
  end if;
  if char_length(trim(coalesce(p_nome, ''))) = 0 then
    raise exception 'Dá um nome pro grupo 🙂';
  end if;

  -- Insere com código novo; em colisão (raríssima), tenta outro.
  loop
    begin
      insert into public.grupos (nome, criado_por)
      values (trim(p_nome), auth.uid())
      returning * into v_grupo;
      exit;
    exception when unique_violation then
      v_tentativas := v_tentativas + 1;
      if v_tentativas >= 5 then raise; end if;
    end;
  end loop;

  insert into public.grupo_membros (grupo_id, usuario_id, papel, nome_exibicao)
  values (
    v_grupo.id,
    auth.uid(),
    'dono',
    coalesce(nullif(trim(p_nome_exibicao), ''), 'Eu')
  );

  return v_grupo;
end;
$$;

create or replace function public.entrar_com_codigo(p_codigo text, p_nome_exibicao text)
returns public.grupos
language plpgsql
security definer
set search_path = public
as $$
declare
  v_grupo public.grupos;
begin
  if auth.uid() is null then
    raise exception 'Não autenticado';
  end if;

  select * into v_grupo
  from public.grupos
  where codigo_convite = upper(trim(coalesce(p_codigo, '')));

  if not found then
    raise exception 'Código não encontrado. Confere se digitou certinho 🙂';
  end if;

  insert into public.grupo_membros (grupo_id, usuario_id, papel, nome_exibicao)
  values (
    v_grupo.id,
    auth.uid(),
    'membro',
    coalesce(nullif(trim(p_nome_exibicao), ''), 'Eu')
  )
  on conflict (grupo_id, usuario_id) do nothing;

  return v_grupo;
end;
$$;

-- Dono troca o código (ex.: vazou pra quem não devia).
create or replace function public.regenerar_codigo_convite(p_grupo_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_codigo text;
  v_tentativas int := 0;
begin
  if not public.eh_dono_grupo(p_grupo_id) then
    raise exception 'Só o dono do grupo pode trocar o código';
  end if;

  loop
    begin
      update public.grupos
      set codigo_convite = public.gerar_codigo_convite()
      where id = p_grupo_id
      returning codigo_convite into v_codigo;
      exit;
    exception when unique_violation then
      v_tentativas := v_tentativas + 1;
      if v_tentativas >= 5 then raise; end if;
    end;
  end loop;

  return v_codigo;
end;
$$;

-- Só usuário logado executa as funções (anon não).
revoke execute on function public.gerar_codigo_convite() from public, anon;
revoke execute on function public.eh_membro(uuid) from public, anon;
revoke execute on function public.eh_dono_grupo(uuid) from public, anon;
revoke execute on function public.criar_grupo(text, text) from public, anon;
revoke execute on function public.entrar_com_codigo(text, text) from public, anon;
revoke execute on function public.regenerar_codigo_convite(uuid) from public, anon;
grant execute on function public.eh_membro(uuid) to authenticated;
grant execute on function public.eh_dono_grupo(uuid) to authenticated;
grant execute on function public.criar_grupo(text, text) to authenticated;
grant execute on function public.entrar_com_codigo(text, text) to authenticated;
grant execute on function public.regenerar_codigo_convite(uuid) to authenticated;

-- ------------------------------------------------------------
-- Proteção extra em tarefas: dono_id é imutável; mover a
-- tarefa pra outro grupo exige ser membro do destino (e, pra
-- virar pessoal, ser o dono dela).
-- ------------------------------------------------------------
create or replace function public.tarefas_proteger_dono()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.dono_id is distinct from old.dono_id then
    raise exception 'dono_id não pode ser alterado';
  end if;
  if new.grupo_id is distinct from old.grupo_id then
    if new.grupo_id is null and old.dono_id <> auth.uid() then
      raise exception 'Só o dono pode tornar a tarefa pessoal';
    end if;
    if new.grupo_id is not null and not public.eh_membro(new.grupo_id) then
      raise exception 'Você não é membro do grupo de destino';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tarefas_proteger_dono on public.tarefas;
create trigger tarefas_proteger_dono
  before update on public.tarefas
  for each row execute procedure public.tarefas_proteger_dono();

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
alter table public.grupos enable row level security;
alter table public.grupo_membros enable row level security;
alter table public.tarefas enable row level security;

-- grupos: só membro vê; dono renomeia/exclui. Criar é via RPC
-- (sem policy de insert = insert direto negado).
drop policy if exists "grupos_select" on public.grupos;
drop policy if exists "grupos_update" on public.grupos;
drop policy if exists "grupos_delete" on public.grupos;

create policy "grupos_select" on public.grupos
  for select using (public.eh_membro(id));

create policy "grupos_update" on public.grupos
  for update
  using (public.eh_dono_grupo(id))
  with check (public.eh_dono_grupo(id));

create policy "grupos_delete" on public.grupos
  for delete using (public.eh_dono_grupo(id));

-- grupo_membros: membro vê os colegas do grupo. Entrar é via
-- RPC (sem insert/update direto = ninguém se promove a dono).
-- Sair: o próprio membro (dono não sai — exclui o grupo).
-- Remover: o dono remove qualquer um, menos a si mesmo.
drop policy if exists "grupo_membros_select" on public.grupo_membros;
drop policy if exists "grupo_membros_delete" on public.grupo_membros;

create policy "grupo_membros_select" on public.grupo_membros
  for select using (public.eh_membro(grupo_id));

create policy "grupo_membros_delete" on public.grupo_membros
  for delete using (
    (usuario_id = auth.uid() and papel <> 'dono')
    or (public.eh_dono_grupo(grupo_id) and usuario_id <> auth.uid())
  );

-- tarefas: pessoal = só o dono; de grupo = só membros.
-- Excluir: quem criou, ou o dono do grupo (faxina).
drop policy if exists "tarefas_select" on public.tarefas;
drop policy if exists "tarefas_insert" on public.tarefas;
drop policy if exists "tarefas_update" on public.tarefas;
drop policy if exists "tarefas_delete" on public.tarefas;

create policy "tarefas_select" on public.tarefas
  for select using (
    (grupo_id is null and dono_id = auth.uid())
    or (grupo_id is not null and public.eh_membro(grupo_id))
  );

create policy "tarefas_insert" on public.tarefas
  for insert with check (
    dono_id = auth.uid()
    and (grupo_id is null or public.eh_membro(grupo_id))
  );

create policy "tarefas_update" on public.tarefas
  for update
  using (
    (grupo_id is null and dono_id = auth.uid())
    or (grupo_id is not null and public.eh_membro(grupo_id))
  )
  with check (
    (grupo_id is null and dono_id = auth.uid())
    or (grupo_id is not null and public.eh_membro(grupo_id))
  );

create policy "tarefas_delete" on public.tarefas
  for delete using (
    dono_id = auth.uid()
    or (grupo_id is not null and public.eh_dono_grupo(grupo_id))
  );
