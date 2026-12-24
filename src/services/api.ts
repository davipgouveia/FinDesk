import { supabase } from '../lib/supabase';
import { hojeISO, proximaOcorrencia, somarDias } from '../lib/datas';
import type { NovaTarefa, Tarefa } from '../types';

/**
 * API de tarefas — tabela única `tarefas`.
 * A RLS garante: cada um vê as próprias + as compartilhadas ("nossas").
 */
export const api = {
  async listarTarefas(): Promise<Tarefa[]> {
    const { data, error } = await supabase
      .from('tarefas')
      .select('*')
      .order('data', { ascending: true, nullsFirst: false })
      .order('hora', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data ?? []) as Tarefa[];
  },

  async criarTarefa(nova: NovaTarefa): Promise<Tarefa> {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw new Error('Usuário não autenticado');
    const { data, error } = await supabase
      .from('tarefas')
      .insert([{ ...nova, dono_id: userData.user.id }])
      .select()
      .single();
    if (error) throw error;
    return data as Tarefa;
  },

  async atualizarTarefa(id: string, patch: Partial<Tarefa>): Promise<Tarefa> {
    const { data, error } = await supabase
      .from('tarefas')
      .update(patch)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data as Tarefa;
  },

  /**
   * Conclui a tarefa. Se for recorrente, já cria a próxima ocorrência
   * (mesma regra, próxima data) — rotina não depende de lembrar de recriar.
   */
  async concluirTarefa(tarefa: Tarefa): Promise<{ proxima: Tarefa | null }> {
    await api.atualizarTarefa(tarefa.id, { feito_em: new Date().toISOString(), prioridade: false });
    const proximaData = proximaOcorrencia(tarefa);
    if (!proximaData) return { proxima: null };
    const proxima = await api.criarTarefa({
      titulo: tarefa.titulo,
      data: proximaData,
      hora: tarefa.hora,
      recorrencia: tarefa.recorrencia,
      recorrencia_dias: tarefa.recorrencia_dias,
      urgente: tarefa.urgente,
      importante: tarefa.importante,
      compartilhada: tarefa.compartilhada,
    });
    return { proxima };
  },

  async reabrirTarefa(id: string): Promise<Tarefa> {
    return api.atualizarTarefa(id, { feito_em: null });
  },

  /** Adia pra amanhã (a partir de hoje, mesmo se estava atrasada). */
  async adiarParaAmanha(id: string): Promise<Tarefa> {
    return api.atualizarTarefa(id, { data: somarDias(hojeISO(), 1) });
  },

  async excluirTarefa(id: string): Promise<void> {
    const { error } = await supabase.from('tarefas').delete().eq('id', id);
    if (error) throw error;
  },
};
