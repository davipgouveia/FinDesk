import { Check, Clock, Repeat, Star, Trash2, CalendarClock, Users } from 'lucide-react';
import { cn } from '../lib/utils';
import { formatarData, hojeISO, rotuloRecorrencia } from '../lib/datas';
import { useAdiarTarefa, useAtualizarTarefa, useConcluirTarefa, useExcluirTarefa, useReabrirTarefa } from '../hooks/useTarefas';
import { useGrupos } from '../hooks/useGrupos';
import { useAuth } from '../contexts/AuthContext';
import { sileo as toast } from './ui/toast/toaster';
import type { Tarefa } from '../types';

interface Props {
  tarefa: Tarefa;
  /** Quantas prioridades pendentes já existem (pra travar no máx. 3). */
  totalPrioridades: number;
  mostrarData?: boolean;
}

export function TarefaItem({ tarefa, totalPrioridades, mostrarData = true }: Props) {
  const concluir = useConcluirTarefa();
  const reabrir = useReabrirTarefa();
  const adiar = useAdiarTarefa();
  const atualizar = useAtualizarTarefa();
  const excluir = useExcluirTarefa();

  const { user } = useAuth();
  const { data: grupos } = useGrupos();
  const grupo = tarefa.grupo_id ? grupos?.find((g) => g.id === tarefa.grupo_id) : undefined;
  const autor = grupo?.membros.find((m) => m.usuario_id === tarefa.dono_id);
  // RLS: exclui quem criou ou o dono do grupo.
  const podeExcluir = tarefa.dono_id === user?.id || grupo?.meu_papel === 'dono';

  const feita = !!tarefa.feito_em;
  const atrasada = !feita && !!tarefa.data && tarefa.data < hojeISO();
  const recorrencia = rotuloRecorrencia(tarefa);

  const alternarPrioridade = () => {
    if (!tarefa.prioridade && totalPrioridades >= 3) {
      toast.warning('Já são 3 prioridades. Conclui ou desmarca uma antes 💛');
      return;
    }
    atualizar.mutate({ id: tarefa.id, patch: { prioridade: !tarefa.prioridade } });
  };

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-2xl border border-white/40 dark:border-white/10 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl px-3 py-3 shadow-sm',
        feita && 'opacity-50',
        tarefa.prioridade && !feita && 'ring-2 ring-amber-400/70',
      )}
    >
      <button
        type="button"
        aria-label={feita ? 'Reabrir tarefa' : 'Concluir tarefa'}
        onClick={() => (feita ? reabrir.mutate(tarefa) : concluir.mutate(tarefa))}
        className={cn(
          'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
          feita
            ? 'border-emerald-500 bg-emerald-500 text-white'
            : 'border-muted-foreground/40 text-transparent hover:border-emerald-500 hover:text-emerald-500',
        )}
      >
        <Check className="h-4 w-4" strokeWidth={3} />
      </button>

      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-sm font-medium', feita && 'line-through')}>{tarefa.titulo}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
          {mostrarData && (
            <span className={cn(atrasada && 'font-semibold text-red-500')}>
              {atrasada ? `atrasada · ${formatarData(tarefa.data)}` : formatarData(tarefa.data)}
            </span>
          )}
          {tarefa.hora && (
            <span className="inline-flex items-center gap-0.5">
              <Clock className="h-3 w-3" /> {tarefa.hora.slice(0, 5)}
            </span>
          )}
          {recorrencia && (
            <span className="inline-flex items-center gap-0.5">
              <Repeat className="h-3 w-3" /> {recorrencia}
            </span>
          )}
          {tarefa.grupo_id && (
            <span className="inline-flex items-center gap-0.5 text-pink-500">
              <Users className="h-3 w-3" /> {grupo?.nome ?? 'grupo'}
              {autor && tarefa.dono_id !== user?.id ? ` · ${autor.nome_exibicao}` : ''}
            </span>
          )}
          {tarefa.urgente && <span className="text-red-500">urgente</span>}
          {tarefa.importante && <span className="text-sky-500">importante</span>}
        </div>
      </div>

      {!feita && (
        <>
          <button
            type="button"
            aria-label="Adiar pra amanhã"
            title="Adiar pra amanhã"
            onClick={() => adiar.mutate(tarefa)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <CalendarClock className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={tarefa.prioridade ? 'Tirar das prioridades' : 'Marcar como prioridade'}
            title="Prioridade (máx. 3)"
            onClick={alternarPrioridade}
            className={cn(
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-secondary',
              tarefa.prioridade ? 'text-amber-400' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Star className="h-4 w-4" fill={tarefa.prioridade ? 'currentColor' : 'none'} />
          </button>
        </>
      )}
      {podeExcluir && (
      <button
        type="button"
        aria-label="Excluir tarefa"
        title="Excluir"
        onClick={() => excluir.mutate(tarefa)}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 className="h-4 w-4" />
      </button>
      )}
    </div>
  );
}
