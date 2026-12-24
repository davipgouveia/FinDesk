import { supabase } from '../lib/supabase';
import { avisarPushEvento } from '../lib/push';
import { hojeISO, somarDias } from '../lib/datas';
import type { Cutucada, Grupo, Modelo, ModeloItem, NovaTarefa, Reacao } from '../types';

async function meuId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Usuário não autenticado');
  return data.user.id;
}

export const fase2Api = {
  // ---- mural do grupo ----
  async atualizarRecado(grupoId: string, recado: string): Promise<Grupo> {
    const { data, error } = await supabase.rpc('atualizar_recado', {
      p_grupo_id: grupoId,
      p_recado: recado,
    });
    if (error) throw error;
    return data as Grupo;
  },

  // ---- cutucadas ----
  async listarCutucadas(): Promise<Cutucada[]> {
    const { data, error } = await supabase
      .from('cutucadas')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    return (data ?? []) as Cutucada[];
  },

  /** RPC garante anti-spam (1 por tarefa/pessoa a cada 4h). */
  async cutucar(tarefaId: string): Promise<Cutucada[]> {
    const { data, error } = await supabase.rpc('cutucar', { p_tarefa_id: tarefaId });
    if (error) throw new Error(error.message);
    const criadas = (data ?? []) as Cutucada[];
    void avisarPushEvento('cutucada', criadas.map((c) => c.id));
    return criadas;
  },

  async marcarCutucadasLidas(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const { error } = await supabase
      .from('cutucadas')
      .update({ lida_em: new Date().toISOString() })
      .in('id', ids);
    if (error) throw error;
  },

  // ---- reações ❤️ ----
  async listarReacoes(): Promise<Reacao[]> {
    const { data, error } = await supabase.from('reacoes').select('*');
    if (error) throw error;
    return (data ?? []) as Reacao[];
  },

  async alternarReacao(tarefaId: string, jaReagi: Reacao | undefined): Promise<void> {
    if (jaReagi) {
      const { error } = await supabase.from('reacoes').delete().eq('id', jaReagi.id);
      if (error) throw error;
      return;
    }
    const eu = await meuId();
    const { data, error } = await supabase
      .from('reacoes')
      .insert([{ tarefa_id: tarefaId, usuario_id: eu, emoji: '❤️' }])
      .select()
      .single();
    if (error) throw error;
    void avisarPushEvento('reacao', [(data as Reacao).id]);
  },

  // ---- modelos de rotina ----
  async listarModelos(): Promise<Modelo[]> {
    const [{ data: modelos, error: e1 }, { data: itens, error: e2 }] = await Promise.all([
      supabase.from('modelos').select('*').order('created_at'),
      supabase.from('modelo_itens').select('*').order('ordem'),
    ]);
    if (e1) throw e1;
    if (e2) throw e2;
    return ((modelos ?? []) as Omit<Modelo, 'itens'>[]).map((m) => ({
      ...m,
      itens: ((itens ?? []) as ModeloItem[]).filter((i) => i.modelo_id === m.id),
    }));
  },

  async criarModelo(nome: string, grupoId: string | null, itens: NovaTarefa[]): Promise<Modelo> {
    const eu = await meuId();
    const { data, error } = await supabase
      .from('modelos')
      .insert([{ nome, dono_id: eu, grupo_id: grupoId }])
      .select()
      .single();
    if (error) throw error;
    const modelo = data as Omit<Modelo, 'itens'>;
    const linhas = itens.map((t, i) => ({
      modelo_id: modelo.id,
      titulo: t.titulo,
      hora: t.hora ?? null,
      recorrencia: t.recorrencia ?? 'nenhuma',
      recorrencia_dias: t.recorrencia_dias ?? null,
      urgente: !!t.urgente,
      importante: !!t.importante,
      ordem: i,
    }));
    const { data: itensSalvos, error: erroItens } = await supabase
      .from('modelo_itens')
      .insert(linhas)
      .select();
    if (erroItens) throw erroItens;
    return { ...modelo, itens: (itensSalvos ?? []) as ModeloItem[] };
  },

  async excluirModelo(id: string): Promise<void> {
    const { error } = await supabase.from('modelos').delete().eq('id', id);
    if (error) throw error;
  },

  /** Aplica o modelo gerando as tarefas pra hoje (ou amanhã). */
  async aplicarModelo(modelo: Modelo, quando: 'hoje' | 'amanha'): Promise<number> {
    const eu = await meuId();
    const data = quando === 'hoje' ? hojeISO() : somarDias(hojeISO(), 1);
    const linhas = modelo.itens.map((i) => ({
      titulo: i.titulo,
      data,
      hora: i.hora,
      recorrencia: i.recorrencia,
      recorrencia_dias: i.recorrencia_dias,
      urgente: i.urgente,
      importante: i.importante,
      grupo_id: modelo.grupo_id,
      dono_id: eu,
    }));
    const { error } = await supabase.from('tarefas').insert(linhas);
    if (error) throw error;
    return linhas.length;
  },
};
