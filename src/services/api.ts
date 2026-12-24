import { supabase } from '../lib/supabase';
import { hojeISO, proximaOcorrencia, somarDias } from '../lib/datas';
import type { Grupo, GrupoCompleto, GrupoMembro, NovaTarefa, Tarefa } from '../types';

/**
 * API de tarefas — tabela `tarefas`.
 * A RLS garante: pessoal (grupo_id null) só o dono vê; tarefa de
 * grupo, só membros daquele grupo veem/editam.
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
      grupo_id: tarefa.grupo_id,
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

/**
 * API de grupos (estilo MyDinDin). Criar/entrar/trocar código vão
 * por RPC security definer no banco — ninguém lista grupos alheios
 * nem se promove a dono por fora.
 */
export const gruposApi = {
  /** Meus grupos, já com membros e meu papel em cada um. */
  async listarMeusGrupos(): Promise<GrupoCompleto[]> {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw new Error('Usuário não autenticado');
    const eu = userData.user.id;

    const { data: minhas, error: erroMinhas } = await supabase
      .from('grupo_membros')
      .select('*')
      .eq('usuario_id', eu);
    if (erroMinhas) throw erroMinhas;
    const vinculos = (minhas ?? []) as GrupoMembro[];
    if (!vinculos.length) return [];

    const ids = vinculos.map((v) => v.grupo_id);
    const [{ data: grupos, error: erroGrupos }, { data: membros, error: erroMembros }] =
      await Promise.all([
        supabase.from('grupos').select('*').in('id', ids).order('created_at'),
        supabase.from('grupo_membros').select('*').in('grupo_id', ids).order('entrou_em'),
      ]);
    if (erroGrupos) throw erroGrupos;
    if (erroMembros) throw erroMembros;

    return ((grupos ?? []) as Grupo[]).map((g) => ({
      ...g,
      membros: ((membros ?? []) as GrupoMembro[]).filter((m) => m.grupo_id === g.id),
      meu_papel: vinculos.find((v) => v.grupo_id === g.id)?.papel ?? 'membro',
    }));
  },

  async criarGrupo(nome: string, nomeExibicao: string): Promise<Grupo> {
    const { data, error } = await supabase.rpc('criar_grupo', {
      p_nome: nome,
      p_nome_exibicao: nomeExibicao,
    });
    if (error) throw error;
    return data as Grupo;
  },

  async entrarComCodigo(codigo: string, nomeExibicao: string): Promise<Grupo> {
    const { data, error } = await supabase.rpc('entrar_com_codigo', {
      p_codigo: codigo,
      p_nome_exibicao: nomeExibicao,
    });
    if (error) throw error;
    return data as Grupo;
  },

  async regenerarCodigo(grupoId: string): Promise<string> {
    const { data, error } = await supabase.rpc('regenerar_codigo_convite', {
      p_grupo_id: grupoId,
    });
    if (error) throw error;
    return data as string;
  },

  /** Sair do grupo (membro) ou remover alguém (dono) — a RLS decide. */
  async removerMembro(grupoId: string, usuarioId: string): Promise<void> {
    const { error } = await supabase
      .from('grupo_membros')
      .delete()
      .eq('grupo_id', grupoId)
      .eq('usuario_id', usuarioId);
    if (error) throw error;
  },

  /** Só o dono (RLS). Apaga também as tarefas do grupo (cascade). */
  async excluirGrupo(grupoId: string): Promise<void> {
    const { error } = await supabase.from('grupos').delete().eq('id', grupoId);
    if (error) throw error;
  },
};
