import { supabase } from '../lib/supabase';
import { hojeISO, proximaOcorrencia, somarDias } from '../lib/datas';
import {
  ehErroDeRede,
  enfileirar,
  lerFila,
  novoId,
  removerDaFila,
  type OperacaoOffline,
} from '../lib/filaOffline';
import type { Grupo, GrupoCompleto, GrupoMembro, NovaTarefa, Tarefa } from '../types';

/**
 * API de tarefas — tabela `tarefas`.
 * A RLS garante: pessoal (grupo_id null) só o dono vê; tarefa de
 * grupo, só membros daquele grupo veem/editam.
 *
 * Offline: as escritas não falham sem internet. A mudança vale na
 * tela na hora e a operação entra na fila (lib/filaOffline) pra
 * sincronizar quando a conexão voltar — ver sincronizarFila().
 */

/** Usuário da sessão guardada no aparelho (não precisa de rede). */
async function usuarioLocal() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
}

function tarefaCompleta(nova: NovaTarefa, donoId: string): Tarefa {
  const agora = new Date().toISOString();
  return {
    id: novoId(),
    titulo: nova.titulo,
    data: nova.data ?? null,
    hora: nova.hora ?? null,
    recorrencia: nova.recorrencia ?? 'nenhuma',
    recorrencia_dias: nova.recorrencia_dias ?? null,
    prioridade: nova.prioridade ?? false,
    urgente: nova.urgente ?? false,
    importante: nova.importante ?? false,
    grupo_id: nova.grupo_id ?? null,
    dono_id: donoId,
    feito_em: null,
    adiamentos: 0,
    foto_path: null,
    concluida_por: null,
    created_at: agora,
    updated_at: agora,
  };
}

/** Insert direto (sem fila). Id gerado no cliente: reenviar não duplica. */
async function inserirTarefa(tarefa: Tarefa): Promise<Tarefa> {
  const { data, error } = await supabase
    .from('tarefas')
    .upsert([tarefa], { onConflict: 'id', ignoreDuplicates: true })
    .select()
    .single();
  if (error) throw error;
  return (data ?? tarefa) as Tarefa;
}

async function atualizarDireto(id: string, patch: Partial<Tarefa>): Promise<Tarefa> {
  const { data, error } = await supabase
    .from('tarefas')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data as Tarefa;
}

/** Concluir direto no banco + próxima ocorrência (sem duplicar em retry). */
async function concluirDireto(tarefa: Tarefa, concluidaPor: string | null): Promise<Tarefa | null> {
  await atualizarDireto(tarefa.id, {
    feito_em: new Date().toISOString(),
    prioridade: false,
    concluida_por: concluidaPor,
  });
  const proximaData = proximaOcorrencia(tarefa);
  if (!proximaData) return null;
  // Se uma sincronização anterior já criou a próxima, não cria outra.
  let consulta = supabase
    .from('tarefas')
    .select('id')
    .eq('titulo', tarefa.titulo)
    .eq('data', proximaData)
    .eq('dono_id', tarefa.dono_id)
    .is('feito_em', null)
    .neq('id', tarefa.id);
  consulta = tarefa.grupo_id
    ? consulta.eq('grupo_id', tarefa.grupo_id)
    : consulta.is('grupo_id', null);
  const { data: existentes } = await consulta.limit(1);
  if (existentes?.length) return null;
  return inserirTarefa(
    tarefaCompleta(
      {
        titulo: tarefa.titulo,
        data: proximaData,
        hora: tarefa.hora,
        recorrencia: tarefa.recorrencia,
        recorrencia_dias: tarefa.recorrencia_dias,
        urgente: tarefa.urgente,
        importante: tarefa.importante,
        grupo_id: tarefa.grupo_id,
      },
      tarefa.dono_id,
    ),
  );
}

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
    const user = await usuarioLocal();
    if (!user) throw new Error('Usuário não autenticado');
    const tarefa = tarefaCompleta(nova, user.id);
    try {
      return await inserirTarefa(tarefa);
    } catch (e) {
      if (!ehErroDeRede(e)) throw e;
      enfileirar({ id: novoId(), tipo: 'criar', tarefa, criadoEm: new Date().toISOString() });
      return tarefa;
    }
  },

  async atualizarTarefa(id: string, patch: Partial<Tarefa>): Promise<Tarefa> {
    try {
      return await atualizarDireto(id, patch);
    } catch (e) {
      if (!ehErroDeRede(e)) throw e;
      enfileirar({ id: novoId(), tipo: 'atualizar', tarefaId: id, patch, criadoEm: new Date().toISOString() });
      return { id, ...patch } as Tarefa;
    }
  },

  /**
   * Conclui a tarefa. Se for recorrente, já cria a próxima ocorrência
   * (mesma regra, próxima data) — rotina não depende de lembrar de recriar.
   * Offline: entra na fila e a próxima nasce na sincronização.
   */
  async concluirTarefa(tarefa: Tarefa): Promise<{ proxima: Tarefa | null }> {
    // Já feita (ex.: toque duplo ou os dois concluindo ao mesmo tempo):
    // não conclui de novo nem duplica a próxima ocorrência recorrente.
    if (tarefa.feito_em) return { proxima: null };
    const user = await usuarioLocal();
    try {
      const proxima = await concluirDireto(tarefa, user?.id ?? null);
      return { proxima };
    } catch (e) {
      if (!ehErroDeRede(e)) throw e;
      enfileirar({
        id: novoId(),
        tipo: 'concluir',
        tarefa,
        concluidaPor: user?.id ?? null,
        criadoEm: new Date().toISOString(),
      });
      return { proxima: null };
    }
  },

  async reabrirTarefa(id: string): Promise<Tarefa> {
    return api.atualizarTarefa(id, { feito_em: null, concluida_por: null });
  },

  /** Adia com um toque e soma no contador de adiamentos. */
  async adiarTarefa(tarefa: Tarefa, destino: 'amanha' | 'mais1h' | 'segunda'): Promise<Tarefa> {
    const hoje = hojeISO();
    let data = tarefa.data;
    let hora = tarefa.hora;
    if (destino === 'amanha') {
      data = somarDias(hoje, 1);
    } else if (destino === 'segunda') {
      // Próxima segunda (se hoje é segunda, vai pra da semana que vem).
      const [y, m, d] = hoje.split('-').map(Number);
      const diff = ((8 - new Date(y, m - 1, d).getDay()) % 7) || 7;
      data = somarDias(hoje, diff);
    } else {
      // +1h: a partir da hora marcada (ou de agora), virando o dia se passar da meia-noite.
      const base = tarefa.hora && tarefa.data === hoje
        ? new Date(`${hoje}T${tarefa.hora.slice(0, 5)}:00`)
        : new Date();
      base.setHours(base.getHours() + 1, base.getMinutes(), 0, 0);
      data = hojeISO(base);
      hora = `${String(base.getHours()).padStart(2, '0')}:${String(base.getMinutes()).padStart(2, '0')}:00`;
    }
    return api.atualizarTarefa(tarefa.id, {
      data,
      hora,
      adiamentos: (tarefa.adiamentos ?? 0) + 1,
    });
  },

  async excluirTarefa(id: string): Promise<void> {
    try {
      const { error } = await supabase.from('tarefas').delete().eq('id', id);
      if (error) throw error;
    } catch (e) {
      if (!ehErroDeRede(e)) throw e;
      enfileirar({ id: novoId(), tipo: 'excluir', tarefaId: id, criadoEm: new Date().toISOString() });
    }
  },
};

let sincronizando = false;

/**
 * Envia a fila offline, na ordem. Para no primeiro erro de rede
 * (tenta de novo na próxima volta de conexão); erro do banco numa
 * operação descarta só ela pra não travar as seguintes pra sempre.
 * Retorna quantas operações foram sincronizadas.
 */
export async function sincronizarFila(): Promise<number> {
  if (sincronizando || !navigator.onLine) return 0;
  sincronizando = true;
  let feitas = 0;
  try {
    for (const op of lerFila()) {
      try {
        await executarOperacao(op);
      } catch (e) {
        if (ehErroDeRede(e)) break;
        console.warn('Operação offline descartada:', op.tipo, e);
      }
      removerDaFila(op.id);
      feitas++;
    }
  } finally {
    sincronizando = false;
  }
  return feitas;
}

async function executarOperacao(op: OperacaoOffline): Promise<void> {
  switch (op.tipo) {
    case 'criar':
      await inserirTarefa(op.tarefa);
      break;
    case 'atualizar':
      await atualizarDireto(op.tarefaId, op.patch);
      break;
    case 'concluir':
      await concluirDireto(op.tarefa, op.concluidaPor);
      break;
    case 'excluir': {
      const { error } = await supabase.from('tarefas').delete().eq('id', op.tarefaId);
      if (error) throw error;
      break;
    }
  }
}

/**
 * API de grupos (estilo MyDinDin). Criar/entrar/trocar código vão
 * por RPC security definer no banco — ninguém lista grupos alheios
 * nem se promove a dono por fora.
 */
export const gruposApi = {
  /** Meus grupos, já com membros e meu papel em cada um. */
  async listarMeusGrupos(): Promise<GrupoCompleto[]> {
    const user = await usuarioLocal();
    if (!user) throw new Error('Usuário não autenticado');
    const eu = user.id;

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
