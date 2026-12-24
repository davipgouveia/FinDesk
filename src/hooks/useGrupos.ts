import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { gruposApi } from '../services/api';
import { TAREFAS_KEY } from './useTarefas';

export const GRUPOS_KEY = ['grupos'] as const;

export function useGrupos() {
  return useQuery({ queryKey: GRUPOS_KEY, queryFn: gruposApi.listarMeusGrupos });
}

/** Toda mudança em grupo pode mudar quais tarefas aparecem: invalida os dois. */
function useMutacaoGrupo<TArgs>(fn: (args: TArgs) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      qc.invalidateQueries({ queryKey: GRUPOS_KEY });
      qc.invalidateQueries({ queryKey: TAREFAS_KEY });
    },
  });
}

export function useCriarGrupo() {
  return useMutacaoGrupo(({ nome, nomeExibicao }: { nome: string; nomeExibicao: string }) =>
    gruposApi.criarGrupo(nome, nomeExibicao),
  );
}

export function useEntrarGrupo() {
  return useMutacaoGrupo(({ codigo, nomeExibicao }: { codigo: string; nomeExibicao: string }) =>
    gruposApi.entrarComCodigo(codigo, nomeExibicao),
  );
}

export function useRegenerarCodigo() {
  return useMutacaoGrupo((grupoId: string) => gruposApi.regenerarCodigo(grupoId));
}

export function useRemoverMembro() {
  return useMutacaoGrupo(({ grupoId, usuarioId }: { grupoId: string; usuarioId: string }) =>
    gruposApi.removerMembro(grupoId, usuarioId),
  );
}

export function useExcluirGrupo() {
  return useMutacaoGrupo((grupoId: string) => gruposApi.excluirGrupo(grupoId));
}
