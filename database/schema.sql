-- ============================================================
-- Rotina a dois (ex-FinDesk) — schema novo, tabela única
-- Branch refactor-rotina · 2026-12-24
--
-- O schema antigo (pacientes/médicos/lembretes/histórico) está
-- preservado em database/schema-legado-clinica.sql — nada foi
-- apagado do histórico. Este arquivo NÃO derruba as tabelas
-- antigas; aplicar num projeto Supabase novo ou no mesmo
-- (convive com as legadas até decidirem limpar).
-- ============================================================

create extension if not exists "uuid-ossp";

-- Tabela única: uma tarefa é tudo que existe.
create table if not exists tarefas (
  id uuid primary key default uuid_generate_v4(),
  titulo text not null check (char_length(trim(titulo)) > 0),
  -- null = caixa de entrada (sem data)
  data date,
  hora time without time zone,
  recorrencia text not null default 'nenhuma'
    check (recorrencia in ('nenhuma', 'diaria', 'dias_semana', 'semanal')),
  -- 0=domingo … 6=sábado; só usado quando recorrencia = 'dias_semana'
  recorrencia_dias int[] check (
    recorrencia_dias is null
    or (array_length(recorrencia_dias, 1) between 1 and 7
        and recorrencia_dias <@ array[0,1,2,3,4,5,6])
  ),
  -- Top 3 do dia (máx. 3 pendentes garantido na UI)
  prioridade boolean not null default false,
  -- Eisenhower (opcional)
  urgente boolean not null default false,
  importante boolean not null default false,
  -- true = tarefa "nossa" (visível pros dois); false = só do dono
  compartilhada boolean not null default false,
  dono_id uuid not null references auth.users(id) on delete cascade,
  feito_em timestamp with time zone,
  created_at timestamp with time zone default timezone('utc'::text, now()),
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

create index if not exists tarefas_dono_data_idx on tarefas (dono_id, data);
create index if not exists tarefas_compartilhada_idx on tarefas (compartilhada) where compartilhada;
create index if not exists tarefas_pendentes_idx on tarefas (data) where feito_em is null;

-- updated_at automático
create or replace function handle_updated_at()
returns trigger as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$ language plpgsql;

drop trigger if exists tarefas_updated_at on tarefas;
create trigger tarefas_updated_at
  before update on tarefas
  for each row execute procedure handle_updated_at();

-- ------------------------------------------------------------
-- RLS: cada um vê/edita as próprias + as compartilhadas ("nossas").
-- Pensado pra 2 usuários (casal): compartilhada = visível pros dois.
-- Se um dia entrar mais gente, trocar por tabela de círculos.
-- ------------------------------------------------------------
alter table tarefas enable row level security;

drop policy if exists "tarefas_select" on tarefas;
drop policy if exists "tarefas_insert" on tarefas;
drop policy if exists "tarefas_update" on tarefas;
drop policy if exists "tarefas_delete" on tarefas;

create policy "tarefas_select" on tarefas
  for select using (dono_id = auth.uid() or compartilhada);

create policy "tarefas_insert" on tarefas
  for insert with check (dono_id = auth.uid());

-- Quem vê (dono ou parceiro, se compartilhada) pode concluir/adiar/editar.
-- dono_id não pode ser trocado pra outra pessoa.
create policy "tarefas_update" on tarefas
  for update
  using (dono_id = auth.uid() or compartilhada)
  with check (dono_id = auth.uid() or compartilhada);

-- Excluir: só o dono (evita apagar a tarefa do outro sem querer).
create policy "tarefas_delete" on tarefas
  for delete using (dono_id = auth.uid());
