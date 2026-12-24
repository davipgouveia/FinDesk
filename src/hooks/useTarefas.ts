import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { hojeISO, somarDias } from '../lib/datas';
import type { NovaTarefa, Tarefa } from '../types';

export const TAREFAS_KEY = ['tarefas'] as const;

export function useTarefas() {
  return useQuery({ queryKey: TAREFAS_KEY, queryFn: api.listarTarefas });
}

function useMutacaoTarefa<TArgs>(
  fn: (args: TArgs) => Promise<unknown>,
  otimista?: (lista: Tarefa[], args: TArgs) => Tarefa[],
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onMutate: async (args) => {
      if (!otimista) return;
      await qc.cancelQueries({ queryKey: TAREFAS_KEY });
      const anterior = qc.getQueryData<Tarefa[]>(TAREFAS_KEY);
      if (anterior) qc.setQueryData<Tarefa[]>(TAREFAS_KEY, otimista(anterior, args));
      return { anterior };
    },
    onError: (_e, _args, ctx) => {
      if (ctx?.anterior) qc.setQueryData(TAREFAS_KEY, ctx.anterior);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: TAREFAS_KEY }),
  });
}

export function useCriarTarefa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (nova: NovaTarefa) => api.criarTarefa(nova),
    // Offline a tarefa já nasce com id definitivo e entra na lista na
    // hora; a fila sincroniza com o banco quando a internet voltar.
    onSuccess: (tarefa) => {
      qc.setQueryData<Tarefa[]>(TAREFAS_KEY, (lista) =>
        lista && !lista.some((x) => x.id === tarefa.id) ? [...lista, tarefa] : lista,
      );
    },
    onSettled: () => qc.invalidateQueries({ queryKey: TAREFAS_KEY }),
  });
}

export function useConcluirTarefa() {
  return useMutacaoTarefa(
    (t: Tarefa) => api.concluirTarefa(t),
    (lista, t) =>
      lista.map((x) =>
        x.id === t.id ? { ...x, feito_em: new Date().toISOString(), prioridade: false } : x,
      ),
  );
}

export function useReabrirTarefa() {
  return useMutacaoTarefa(
    (t: Tarefa) => api.reabrirTarefa(t.id),
    (lista, t) => lista.map((x) => (x.id === t.id ? { ...x, feito_em: null } : x)),
  );
}

export type DestinoAdiar = 'amanha' | 'mais1h' | 'segunda';

export function useAdiarTarefa() {
  return useMutacaoTarefa(
    ({ tarefa, destino }: { tarefa: Tarefa; destino: DestinoAdiar }) =>
      api.adiarTarefa(tarefa, destino),
    (lista, { tarefa, destino }) =>
      lista.map((x) =>
        x.id === tarefa.id
          ? {
              ...x,
              data: destino === 'amanha' ? somarDias(hojeISO(), 1) : x.data,
              adiamentos: (x.adiamentos ?? 0) + 1,
            }
          : x,
      ),
  );
}

export function useAtualizarTarefa() {
  return useMutacaoTarefa(
    ({ id, patch }: { id: string; patch: Partial<Tarefa> }) => api.atualizarTarefa(id, patch),
    (lista, { id, patch }) => lista.map((x) => (x.id === id ? { ...x, ...patch } : x)),
  );
}

export function useExcluirTarefa() {
  return useMutacaoTarefa(
    (t: Tarefa) => api.excluirTarefa(t.id),
    (lista, t) => lista.filter((x) => x.id !== t.id),
  );
}
