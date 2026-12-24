-- Seed opcional do Rotina a dois: algumas tarefas de exemplo.
-- Rode DEPOIS de criar as contas no Auth e aplicar schema.sql.
-- Usa o primeiro usuário de auth.users como dono (ajuste se precisar).
-- O seed antigo da clínica está em seed-legado-clinica.sql.

DO $$
DECLARE
  v_user_id uuid;
BEGIN
  select id into v_user_id from auth.users limit 1;
  if v_user_id is null then
    RAISE NOTICE 'Nenhum usuário em auth.users. Crie uma conta primeiro.';
    RETURN;
  end if;

  insert into tarefas (titulo, data, prioridade, importante, dono_id) values
    ('Exemplo: prioridade do dia', current_date, true, true, v_user_id),
    ('Exemplo: tarefa de hoje', current_date, false, false, v_user_id),
    ('Exemplo: sem data (caixa de entrada)', null, false, false, v_user_id);

  insert into tarefas (titulo, data, hora, recorrencia, recorrencia_dias, compartilhada, dono_id) values
    ('Exemplo: devocional a dois', current_date, '20:00', 'dias_semana', array[1], true, v_user_id);
END $$;
