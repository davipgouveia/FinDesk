import { useEffect, useRef, useState } from 'react';
import {
  CalendarClock, Camera, Check, Clock, Heart, History, Pointer, Repeat, Star, Trash2, Users, X,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { formatarData, hojeISO, rotuloRecorrencia } from '../lib/datas';
import { enviarFotoTarefa, urlFotoTarefa } from '../lib/foto';
import {
  useAdiarTarefa, useAtualizarTarefa, useConcluirTarefa, useExcluirTarefa, useReabrirTarefa,
  type DestinoAdiar,
} from '../hooks/useTarefas';
import { useGrupos } from '../hooks/useGrupos';
import { useAlternarReacao, useCutucar, useReacoes } from '../hooks/useFase2';
import { useAuth } from '../contexts/AuthContext';
import { sileo as toast } from './ui/toast/toaster';
import type { Tarefa } from '../types';

interface Props {
  tarefa: Tarefa;
  totalPrioridades: number;
  mostrarData?: boolean;
}

const btnAcao =
  'flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground';

export function TarefaItem({ tarefa, totalPrioridades, mostrarData = true }: Props) {
  const concluir = useConcluirTarefa();
  const reabrir = useReabrirTarefa();
  const adiar = useAdiarTarefa();
  const atualizar = useAtualizarTarefa();
  const excluir = useExcluirTarefa();
  const cutucar = useCutucar();
  const alternarReacao = useAlternarReacao();
  const { data: reacoes } = useReacoes();

  const { user } = useAuth();
  const { data: grupos } = useGrupos();
  const grupo = tarefa.grupo_id ? grupos?.find((g) => g.id === tarefa.grupo_id) : undefined;
  const autor = grupo?.membros.find((m) => m.usuario_id === tarefa.dono_id);
  const podeExcluir = tarefa.dono_id === user?.id || grupo?.meu_papel === 'dono';

  const [adiando, setAdiando] = useState(false);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [fotoAberta, setFotoAberta] = useState(false);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const fotoInputRef = useRef<HTMLInputElement>(null);

  const feita = !!tarefa.feito_em;
  const atrasada = !feita && !!tarefa.data && tarefa.data < hojeISO();
  const recorrencia = rotuloRecorrencia(tarefa);
  const reacoesDaTarefa = (reacoes ?? []).filter((r) => r.tarefa_id === tarefa.id);
  const minhaReacao = reacoesDaTarefa.find((r) => r.usuario_id === user?.id);
  const outrosNoGrupo = (grupo?.membros ?? []).filter((m) => m.usuario_id !== user?.id);

  useEffect(() => {
    let vivo = true;
    if (tarefa.foto_path) {
      urlFotoTarefa(tarefa.foto_path).then((u) => vivo && setFotoUrl(u));
    } else setFotoUrl(null);
    return () => { vivo = false; };
  }, [tarefa.foto_path]);

  const alternarPrioridade = () => {
    if (!tarefa.prioridade && totalPrioridades >= 3) {
      toast.warning('Já são 3 prioridades. Conclui ou desmarca uma antes 💛');
      return;
    }
    atualizar.mutate({ id: tarefa.id, patch: { prioridade: !tarefa.prioridade } });
  };

  const adiarPara = (destino: DestinoAdiar) => {
    setAdiando(false);
    adiar.mutate(
      { tarefa, destino },
      {
        onSuccess: () =>
          toast.success(
            destino === 'amanha' ? 'Adiada pra amanhã. Sem culpa, mas amanhã vai 💛'
              : destino === 'mais1h' ? 'Adiada por 1 horinha ⏰' : 'Adiada pra segunda 📅',
          ),
        onError: () => toast.error('Não consegui adiar. Tenta de novo?'),
      },
    );
  };

  const aoEscolherFoto = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setEnviandoFoto(true);
    try {
      const caminho = await enviarFotoTarefa(tarefa.id, arquivo);
      toast.success('Foto anexada 📸');
      atualizar.mutate({ id: tarefa.id, patch: { foto_path: caminho } });
    } catch {
      toast.error('Não consegui enviar a foto. Confere a conexão?');
    } finally {
      setEnviandoFoto(false);
    }
  };

  return (
    <div
      className={cn(
        'rounded-2xl border border-white/40 dark:border-white/10 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl px-3 py-3 shadow-sm',
        feita && 'opacity-60',
        tarefa.prioridade && !feita && 'ring-2 ring-amber-400/70',
      )}
    >
      <div className="flex items-center gap-1.5">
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
            {(tarefa.adiamentos ?? 0) > 0 && !feita && (
              <span className="inline-flex items-center gap-0.5" title="Vezes adiada">
                <History className="h-3 w-3" /> adiada {tarefa.adiamentos}×
              </span>
            )}
            {tarefa.urgente && <span className="text-red-500">urgente</span>}
            {tarefa.importante && <span className="text-sky-500">importante</span>}
          </div>
        </div>

        {fotoUrl && (
          <button
            type="button"
            onClick={() => setFotoAberta(true)}
            aria-label="Ver foto da tarefa"
            className="h-11 w-11 shrink-0 overflow-hidden rounded-xl"
          >
            <img src={fotoUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
          </button>
        )}

        {!feita && (
          <>
            {tarefa.grupo_id && outrosNoGrupo.length > 0 && (
              <button
                type="button"
                aria-label="Cutucar o grupo"
                title="Cutucar: amor, e aí? 👀"
                disabled={cutucar.isPending}
                onClick={() =>
                  cutucar.mutate(tarefa.id, {
                    onSuccess: () => toast.success('Cutucada enviada 👀'),
                    onError: (e) => toast.warning(e instanceof Error ? e.message : 'Não deu pra cutucar agora.'),
                  })
                }
                className={btnAcao}
              >
                <Pointer className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              aria-label="Adiar tarefa"
              title="Adiar"
              aria-expanded={adiando}
              onClick={() => setAdiando((v) => !v)}
              className={btnAcao}
            >
              <CalendarClock className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label={tarefa.prioridade ? 'Tirar das prioridades' : 'Marcar como prioridade'}
              title="Prioridade (máx. 3)"
              onClick={alternarPrioridade}
              className={cn(btnAcao, tarefa.prioridade && 'text-amber-400 hover:text-amber-400')}
            >
              <Star className="h-4 w-4" fill={tarefa.prioridade ? 'currentColor' : 'none'} />
            </button>
          </>
        )}

        {feita && tarefa.grupo_id && (
          <button
            type="button"
            aria-label={minhaReacao ? 'Tirar reação' : 'Reagir com coração'}
            title="Reagir ❤️"
            onClick={() =>
              alternarReacao.mutate(
                { tarefaId: tarefa.id, minha: minhaReacao },
                { onError: () => toast.error('Não consegui reagir agora.') },
              )
            }
            className={cn(btnAcao, 'gap-1 px-2', minhaReacao && 'text-pink-500 hover:text-pink-500')}
          >
            <Heart className="h-4 w-4" fill={minhaReacao ? 'currentColor' : 'none'} />
            {reacoesDaTarefa.length > 0 && <span className="text-xs">{reacoesDaTarefa.length}</span>}
          </button>
        )}

        <button
          type="button"
          aria-label={tarefa.foto_path ? 'Trocar foto (opcional)' : 'Anexar foto (opcional)'}
          title="Foto (opcional)"
          disabled={enviandoFoto}
          onClick={() => fotoInputRef.current?.click()}
          className={cn(btnAcao, enviandoFoto && 'animate-pulse')}
        >
          <Camera className="h-4 w-4" />
        </button>
        <input
          ref={fotoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => { void aoEscolherFoto(e.target.files?.[0]); e.target.value = ''; }}
        />

        {podeExcluir && (
          <button
            type="button"
            aria-label="Excluir tarefa"
            title="Excluir"
            onClick={() => excluir.mutate(tarefa)}
            className={cn(btnAcao, 'hover:bg-destructive/10 hover:text-destructive')}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {adiando && !feita && (
        <div className="mt-2 flex flex-wrap gap-2">
          {([
            ['mais1h', '+1h'],
            ['amanha', 'Amanhã'],
            ['segunda', 'Segunda'],
          ] as [DestinoAdiar, string][]).map(([destino, rotulo]) => (
            <button
              key={destino}
              type="button"
              onClick={() => adiarPara(destino)}
              className="min-h-11 rounded-full bg-secondary px-4 text-xs font-medium text-foreground"
            >
              {rotulo}
            </button>
          ))}
        </div>
      )}

      {fotoAberta && fotoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-label="Foto da tarefa"
          onClick={() => setFotoAberta(false)}
        >
          <img src={fotoUrl} alt={tarefa.titulo} className="max-h-[85dvh] max-w-full rounded-2xl object-contain" />
          <button
            type="button"
            aria-label="Fechar foto"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
