import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fase2Api } from '../services/fase2';
import { TAREFAS_KEY } from './useTarefas';
import { GRUPOS_KEY } from './useGrupos';
import type { Modelo, NovaTarefa, Reacao } from '../types';

export const CUTUCADAS_KEY = ['cutucadas'] as const;
export const REACOES_KEY = ['reacoes'] as const;
export const MODELOS_KEY = ['modelos'] as const;

export function useCutucadas() {
  return useQuery({ queryKey: CUTUCADAS_KEY, queryFn: fase2Api.listarCutucadas });
}
export function useReacoes() {
  return useQuery({ queryKey: REACOES_KEY, queryFn: fase2Api.listarReacoes });
}
export function useModelos() {
  return useQuery({ queryKey: MODELOS_KEY, queryFn: fase2Api.listarModelos });
}

export function useCutucar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tarefaId: string) => fase2Api.cutucar(tarefaId),
    onSettled: () => qc.invalidateQueries({ queryKey: CUTUCADAS_KEY }),
  });
}

export function useMarcarCutucadasLidas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => fase2Api.marcarCutucadasLidas(ids),
    onSettled: () => qc.invalidateQueries({ queryKey: CUTUCADAS_KEY }),
  });
}

export function useAlternarReacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ tarefaId, minha }: { tarefaId: string; minha?: Reacao }) =>
      fase2Api.alternarReacao(tarefaId, minha),
    onSettled: () => qc.invalidateQueries({ queryKey: REACOES_KEY }),
  });
}

export function useAtualizarRecado() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ grupoId, recado }: { grupoId: string; recado: string }) =>
      fase2Api.atualizarRecado(grupoId, recado),
    onSettled: () => qc.invalidateQueries({ queryKey: GRUPOS_KEY }),
  });
}

export function useCriarModelo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ nome, grupoId, itens }: { nome: string; grupoId: string | null; itens: NovaTarefa[] }) =>
      fase2Api.criarModelo(nome, grupoId, itens),
    onSettled: () => qc.invalidateQueries({ queryKey: MODELOS_KEY }),
  });
}

export function useExcluirModelo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => fase2Api.excluirModelo(id),
    onSettled: () => qc.invalidateQueries({ queryKey: MODELOS_KEY }),
  });
}

export function useAplicarModelo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ modelo, quando }: { modelo: Modelo; quando: 'hoje' | 'amanha' }) =>
      fase2Api.aplicarModelo(modelo, quando),
    onSettled: () => qc.invalidateQueries({ queryKey: TAREFAS_KEY }),
  });
}
