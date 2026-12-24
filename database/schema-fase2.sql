-- ============================================================
-- Hoje Vai — Fase 2 (24/12/2026): push, cutucada, streak (front),
-- adiar com contador, modelos de rotina, foto opcional, mural
-- do grupo e reação ao concluir.
--
-- Aplica POR CIMA do schema de grupos (tarefas + grupos +
-- grupo_membros já existem no projeto Findesk). Colar inteiro no
-- SQL Editor e rodar de uma vez.
--
-- Idempotente e SEM drops: rodar de novo não quebra e o editor
-- NÃO deve pedir confirmação de operação destrutiva (não há
-- drop/delete/update de dados aqui — só create/add if not exists
-- e policies criadas via bloco DO só quando ainda não existem).
--
-- Foto é OPCIONAL (decisão do Davi): foto_path pode ficar null
-- pra sempre; bucket privado com policies por dono/grupo.
-- ============================================================

create extension if not exists "uuid-ossp";

-- ------------------------------------------------------------
-- Tarefas: contador de adiamentos, foto opcional, quem concluiu
-- ------------------------------------------------------------
alter table public.tarefas
  add column if not exists adiamentos int not null default 0
    check (adiamentos >= 0);
alter table public.tarefas
  add column if not exists foto_path text;
alter table public.tarefas
  add column if not exists concluida_por uuid references auth.users(id) on delete set null;

-- ------------------------------------------------------------
-- Muralzinho do grupo (recado fixo, editável por membros via RPC)
-- ------------------------------------------------------------
alter table public.grupos add column if not exists recado text
  check (recado is null or char_length(recado) <= 280);
alter table public.grupos add column if not exists recado_por uuid
  references auth.users(id) on delete set null;
alter table public.grupos add column if not exists recado_em timestamptz;

-- Membro atualiza SÓ o recado (a policy de update de grupos é só
-- do dono, de propósito — esta RPC é a exceção estreita).
create or replace function public.atualizar_recado(p_grupo_id uuid, p_recado text)
returns public.grupos
language plpgsql security definer set search_path = public
as $$
declare v_grupo public.grupos;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if not public.eh_membro(p_grupo_id) then
    raise exception 'Você não é membro deste grupo';
  end if;
  update public.grupos
     set recado = nullif(trim(coalesce(p_recado, '')), ''),
         recado_por = auth.uid(),
         recado_em = timezone('utc'::text, now())
   where id = p_grupo_id
   returning * into v_grupo;
  return v_grupo;
end;
$$;

-- ------------------------------------------------------------
-- Push: uma subscription por aparelho/navegador do usuário
-- ------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default uuid_generate_v4(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);
create index if not exists push_subscriptions_usuario_idx
  on public.push_subscriptions (usuario_id);

-- Registro de avisos já enviados (dedupe do cron: lembrete/resumo
-- não sai duas vezes). Só a Edge Function (service_role) mexe —
-- RLS ligado e nenhuma policy = ninguém via anon/authenticated.
create table if not exists public.push_avisos (
  chave text primary key,
  enviado_em timestamptz not null default timezone('utc'::text, now())
);

-- ------------------------------------------------------------
-- Cutucadas: "amor, e aí? 👀" numa tarefa de grupo.
-- Escrita só via RPC cutucar() (anti-spam no banco).
-- ------------------------------------------------------------
create table if not exists public.cutucadas (
  id uuid primary key default uuid_generate_v4(),
  tarefa_id uuid not null references public.tarefas(id) on delete cascade,
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  de_id uuid not null references auth.users(id) on delete cascade,
  para_id uuid not null references auth.users(id) on delete cascade,
  lida_em timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now())
);
create index if not exists cutucadas_para_idx
  on public.cutucadas (para_id, lida_em, created_at desc);
create index if not exists cutucadas_tarefa_idx
  on public.cutucadas (tarefa_id, de_id, created_at desc);

-- Cutuca todos os OUTROS membros do grupo da tarefa.
-- Anti-spam: no máximo 1 cutucada por pessoa/tarefa a cada 4h.
create or replace function public.cutucar(p_tarefa_id uuid)
returns setof public.cutucadas
language plpgsql security definer set search_path = public
as $$
declare v_tarefa public.tarefas; v_ultima timestamptz;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  select * into v_tarefa from public.tarefas where id = p_tarefa_id;
  if not found or v_tarefa.grupo_id is null then
    raise exception 'Cutucada é só em tarefa de grupo';
  end if;
  if not public.eh_membro(v_tarefa.grupo_id) then
    raise exception 'Você não é membro deste grupo';
  end if;
  if v_tarefa.feito_em is not null then
    raise exception 'Essa já foi feita 💛';
  end if;
  select max(created_at) into v_ultima from public.cutucadas
   where tarefa_id = p_tarefa_id and de_id = auth.uid();
  if v_ultima is not null and v_ultima > timezone('utc'::text, now()) - interval '4 hours' then
    raise exception 'Calma 😄 Já cutucou essa tarefa há pouco — tenta de novo em algumas horas.';
  end if;
  return query
    insert into public.cutucadas (tarefa_id, grupo_id, de_id, para_id)
    select p_tarefa_id, v_tarefa.grupo_id, auth.uid(), m.usuario_id
      from public.grupo_membros m
     where m.grupo_id = v_tarefa.grupo_id and m.usuario_id <> auth.uid()
    returning *;
end;
$$;

-- ------------------------------------------------------------
-- Reações ❤️ em tarefa de grupo concluída
-- ------------------------------------------------------------
create table if not exists public.reacoes (
  id uuid primary key default uuid_generate_v4(),
  tarefa_id uuid not null references public.tarefas(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null default '❤️' check (char_length(emoji) <= 8),
  created_at timestamptz not null default timezone('utc'::text, now()),
  unique (tarefa_id, usuario_id, emoji)
);
create index if not exists reacoes_tarefa_idx on public.reacoes (tarefa_id);

-- ------------------------------------------------------------
-- Modelos de rotina: conjunto de tarefas pra aplicar num toque.
-- Pessoal (grupo_id null, só o dono) ou de grupo (membros).
-- ------------------------------------------------------------
create table if not exists public.modelos (
  id uuid primary key default uuid_generate_v4(),
  nome text not null check (char_length(trim(nome)) between 1 and 60),
  dono_id uuid not null references auth.users(id) on delete cascade,
  grupo_id uuid references public.grupos(id) on delete cascade,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);
create table if not exists public.modelo_itens (
  id uuid primary key default uuid_generate_v4(),
  modelo_id uuid not null references public.modelos(id) on delete cascade,
  titulo text not null check (char_length(trim(titulo)) > 0),
  hora time without time zone,
  recorrencia text not null default 'nenhuma'
    check (recorrencia in ('nenhuma', 'diaria', 'dias_semana', 'semanal')),
  recorrencia_dias int[] check (
    recorrencia_dias is null
    or (array_length(recorrencia_dias, 1) between 1 and 7
        and recorrencia_dias <@ array[0,1,2,3,4,5,6])
  ),
  urgente boolean not null default false,
  importante boolean not null default false,
  ordem int not null default 0
);
create index if not exists modelo_itens_modelo_idx
  on public.modelo_itens (modelo_id, ordem);

-- Acesso a um modelo: dono (pessoal) ou membro do grupo dele.
create or replace function public.pode_ver_modelo(p_modelo_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.modelos m
    where m.id = p_modelo_id
      and ((m.grupo_id is null and m.dono_id = auth.uid())
           or (m.grupo_id is not null and public.eh_membro(m.grupo_id)))
  );
$$;

-- ------------------------------------------------------------
-- Permissões das funções novas (só logado)
-- ------------------------------------------------------------
revoke execute on function public.atualizar_recado(uuid, text) from public, anon;
revoke execute on function public.cutucar(uuid) from public, anon;
revoke execute on function public.pode_ver_modelo(uuid) from public, anon;
grant execute on function public.atualizar_recado(uuid, text) to authenticated;
grant execute on function public.cutucar(uuid) to authenticated;
grant execute on function public.pode_ver_modelo(uuid) to authenticated;

-- ------------------------------------------------------------
-- RLS das tabelas novas (policies criadas só se não existirem —
-- sem drop, pra não disparar aviso destrutivo nem apagar regra)
-- ------------------------------------------------------------
alter table public.push_subscriptions enable row level security;
alter table public.push_avisos enable row level security;
alter table public.cutucadas enable row level security;
alter table public.reacoes enable row level security;
alter table public.modelos enable row level security;
alter table public.modelo_itens enable row level security;

do $$
begin
  -- push_subscriptions: só o dono, em tudo.
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='push_subscriptions' and policyname='push_subs_select') then
    create policy "push_subs_select" on public.push_subscriptions
      for select using (usuario_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='push_subscriptions' and policyname='push_subs_insert') then
    create policy "push_subs_insert" on public.push_subscriptions
      for insert with check (usuario_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='push_subscriptions' and policyname='push_subs_update') then
    create policy "push_subs_update" on public.push_subscriptions
      for update using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='push_subscriptions' and policyname='push_subs_delete') then
    create policy "push_subs_delete" on public.push_subscriptions
      for delete using (usuario_id = auth.uid());
  end if;

  -- cutucadas: quem mandou e quem recebeu veem; quem recebeu
  -- marca como lida. Insert direto negado (só RPC cutucar).
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='cutucadas' and policyname='cutucadas_select') then
    create policy "cutucadas_select" on public.cutucadas
      for select using (de_id = auth.uid() or para_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='cutucadas' and policyname='cutucadas_update') then
    create policy "cutucadas_update" on public.cutucadas
      for update using (para_id = auth.uid()) with check (para_id = auth.uid());
  end if;

  -- reacoes: membros do grupo da tarefa veem; reagir exige ser
  -- membro e a tarefa estar concluída; tirar a própria reação.
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='reacoes' and policyname='reacoes_select') then
    create policy "reacoes_select" on public.reacoes
      for select using (exists (
        select 1 from public.tarefas t
        where t.id = tarefa_id and t.grupo_id is not null
          and public.eh_membro(t.grupo_id)));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='reacoes' and policyname='reacoes_insert') then
    create policy "reacoes_insert" on public.reacoes
      for insert with check (
        usuario_id = auth.uid()
        and exists (
          select 1 from public.tarefas t
          where t.id = tarefa_id and t.grupo_id is not null
            and t.feito_em is not null
            and public.eh_membro(t.grupo_id)));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='reacoes' and policyname='reacoes_delete') then
    create policy "reacoes_delete" on public.reacoes
      for delete using (usuario_id = auth.uid());
  end if;

  -- modelos: pessoal só o dono; de grupo, membros veem/aplicam.
  -- Criar exige ser o dono e (se grupo) membro. Editar/excluir:
  -- quem criou ou o dono do grupo.
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='modelos' and policyname='modelos_select') then
    create policy "modelos_select" on public.modelos
      for select using (
        (grupo_id is null and dono_id = auth.uid())
        or (grupo_id is not null and public.eh_membro(grupo_id)));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='modelos' and policyname='modelos_insert') then
    create policy "modelos_insert" on public.modelos
      for insert with check (
        dono_id = auth.uid()
        and (grupo_id is null or public.eh_membro(grupo_id)));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='modelos' and policyname='modelos_update') then
    create policy "modelos_update" on public.modelos
      for update
      using (dono_id = auth.uid() or (grupo_id is not null and public.eh_dono_grupo(grupo_id)))
      with check (dono_id = auth.uid() or (grupo_id is not null and public.eh_dono_grupo(grupo_id)));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='modelos' and policyname='modelos_delete') then
    create policy "modelos_delete" on public.modelos
      for delete using (
        dono_id = auth.uid()
        or (grupo_id is not null and public.eh_dono_grupo(grupo_id)));
  end if;

  -- modelo_itens: segue o acesso do modelo pai.
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='modelo_itens' and policyname='modelo_itens_select') then
    create policy "modelo_itens_select" on public.modelo_itens
      for select using (public.pode_ver_modelo(modelo_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='modelo_itens' and policyname='modelo_itens_insert') then
    create policy "modelo_itens_insert" on public.modelo_itens
      for insert with check (public.pode_ver_modelo(modelo_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='modelo_itens' and policyname='modelo_itens_update') then
    create policy "modelo_itens_update" on public.modelo_itens
      for update using (public.pode_ver_modelo(modelo_id))
      with check (public.pode_ver_modelo(modelo_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='modelo_itens' and policyname='modelo_itens_delete') then
    create policy "modelo_itens_delete" on public.modelo_itens
      for delete using (public.pode_ver_modelo(modelo_id));
  end if;
end;
$$;

-- updated_at de modelos/push_subscriptions (função já existe)
do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'modelos_updated_at') then
    create trigger modelos_updated_at before update on public.modelos
      for each row execute procedure public.handle_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'push_subs_updated_at') then
    create trigger push_subs_updated_at before update on public.push_subscriptions
      for each row execute procedure public.handle_updated_at();
  end if;
end;
$$;

-- ------------------------------------------------------------
-- Foto opcional: bucket PRIVADO fotos-tarefas.
-- Caminho: <usuario_id>/<tarefa_id>.jpg (quem enviou é a pasta).
-- Leitura: dono da pasta OU membro do grupo da tarefa cuja
-- foto_path aponta pra esse objeto. Escrita: só na própria pasta.
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('fotos-tarefas', 'fotos-tarefas', false)
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='fotos_tarefas_select') then
    create policy "fotos_tarefas_select" on storage.objects
      for select using (
        bucket_id = 'fotos-tarefas'
        and (
          (storage.foldername(name))[1] = auth.uid()::text
          or exists (
            select 1 from public.tarefas t
            where t.foto_path = name
              and t.grupo_id is not null
              and public.eh_membro(t.grupo_id))
        ));
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='fotos_tarefas_insert') then
    create policy "fotos_tarefas_insert" on storage.objects
      for insert with check (
        bucket_id = 'fotos-tarefas'
        and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='fotos_tarefas_update') then
    create policy "fotos_tarefas_update" on storage.objects
      for update using (
        bucket_id = 'fotos-tarefas'
        and (storage.foldername(name))[1] = auth.uid()::text)
      with check (
        bucket_id = 'fotos-tarefas'
        and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='fotos_tarefas_delete') then
    create policy "fotos_tarefas_delete" on storage.objects
      for delete using (
        bucket_id = 'fotos-tarefas'
        and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end;
$$;
