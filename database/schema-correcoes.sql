-- ============================================================
-- Hoje Vai — correções de divergência banco × schema (24/12/2026)
-- Rodar no SQL Editor do Supabase (Findesk Project). Idempotente.
--
-- A tabela tarefas em produção nasceu com recorrencia_dias NOT NULL,
-- mas o schema (database/schema.sql) e o app tratam a coluna como
-- anulável (null = recorrência não é "dias_semana"). Sem esta
-- correção, criar tarefa sem dias da semana falha com 23502 —
-- tanto pelo app quanto pela API.
-- ============================================================

alter table public.tarefas
  alter column recorrencia_dias drop not null;

-- Mesma divergência pode existir nos itens de modelo de rotina.
alter table public.modelo_itens
  alter column recorrencia_dias drop not null;
