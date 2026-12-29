import { useEffect, useRef, useState } from 'react';
import {
  CalendarClock, Camera, Check, Clock, Heart, History, Pencil, Pointer, Repeat, RotateCcw,
  Star, Trash2, Users, X,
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
import { Modal } from './ui/Modal';
import type { Tarefa } from '../types';

interface Props {
  tarefa: Tarefa;
  totalPrioridades: number;
  mostrarData?: boolean;
  /** Posição na lista, pro stagger de entrada (teto de 8). */
  indice?: number;
}

const btnAcao =
  'press flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground';

export function TarefaItem({ tarefa, totalPrioridades, mostrarData = true, indice = 0 }: Props) {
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
  const [saindo, setSaindo] = useState(false);
  const [cutucando, setCutucando] = useState(false);
  const [coracaoKey, setCoracaoKey] = useState(0);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [fotoAberta, setFotoAberta] = useState(false);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [detalheAberto, setDetalheAberto] = useState(false);
  const [editando, setEditando] = useState(false);
  const [confirmandoExcluir, setConfirmandoExcluir] = useState(false);
  const [tituloEdit, setTituloEdit] = useState(tarefa.titulo);
  const [dataEdit, setDataEdit] = useState(tarefa.data ?? '');
  const [horaEdit, setHoraEdit] = useState(tarefa.hora?.slice(0, 5) ?? '');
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

  /** Anima a saída do item e só então executa (respeita reduced-motion). */
  const sairE = (acao: () => void) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { acao(); return; }
    setSaindo(true);
    window.setTimeout(acao, 200);
  };

  const adiarPara = (destino: DestinoAdiar) => {
    setAdiando(false);
    sairE(() => adiar.mutate(
      { tarefa, destino },
      {
        onSuccess: () =>
          toast.success(
            destino === 'amanha' ? 'Adiada pra amanhã. Sem culpa, mas amanhã vai 💛'
              : destino === 'mais1h' ? 'Adiada por 1 horinha ⏰' : 'Adiada pra segunda 📅',
          ),
        onError: () => { setSaindo(false); toast.error('Não consegui adiar. Tenta de novo?'); },
      },
    ));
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

  const abrirDetalhe = () => {
    setTituloEdit(tarefa.titulo);
    setDataEdit(tarefa.data ?? '');
    setHoraEdit(tarefa.hora?.slice(0, 5) ?? '');
    setEditando(false);
    setConfirmandoExcluir(false);
    setDetalheAberto(true);
  };

  const salvarEdicao = () => {
    const titulo = tituloEdit.trim();
    if (!titulo) { toast.warning('O título não pode ficar vazio 💛'); return; }
    atualizar.mutate(
      { id: tarefa.id, patch: { titulo, data: dataEdit || null, hora: horaEdit || null } },
      {
        onSuccess: () => { setEditando(false); toast.success('Compromisso atualizado ✅'); },
        onError: () => toast.error('Não consegui salvar. Tenta de novo?'),
      },
    );
  };

  const nomeConcluiu = tarefa.concluida_por
    ? grupo?.membros.find((m) => m.usuario_id === tarefa.concluida_por)?.nome_exibicao
      ?? (tarefa.concluida_por === user?.id ? 'você' : undefined)
    : undefined;
  const dataHora = (iso: string) =>
    new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  return (
    <div
      data-flip={tarefa.id}
      style={{ '--i': Math.min(indice, 8) } as React.CSSProperties}
      className={cn(
        'anim-item card-hover rounded-2xl border border-border/50 bg-card/45 backdrop-blur-xl px-3 py-3 transition-opacity duration-300',
        feita && 'opacity-60',
        tarefa.prioridade && !feita && 'border-amber-400/50',
        saindo && 'anim-saindo',
      )}
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={feita ? 'Reabrir tarefa' : 'Concluir tarefa'}
          onClick={() => (feita ? reabrir.mutate(tarefa) : concluir.mutate(tarefa))}
          className={cn(
            'press flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-200',
            feita
              ? 'check-pop border-transparent bg-marca text-white'
              : 'border-muted-foreground/35 text-transparent hover:border-amber-400 hover:text-amber-400',
          )}
        >
          <Check key={String(feita)} className={cn('h-4 w-4', feita && 'check-desenha')} strokeWidth={3} />
        </button>

        <button
          type="button"
          onClick={abrirDetalhe}
          aria-label={`Ver detalhes de ${tarefa.titulo}`}
          className="min-w-0 flex-1 text-left"
        >
          <p className="line-clamp-2 text-sm font-medium sm:truncate">
            <span className="titulo-riscado" data-feita={feita}>{tarefa.titulo}</span>
          </p>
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
        </button>

        {fotoUrl && (
          <button
            type="button"
            onClick={() => setFotoAberta(true)}
            aria-label="Ver foto da tarefa"
            className="press h-11 w-11 shrink-0 overflow-hidden rounded-xl"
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
                onClick={() => {
                  setCutucando(true);
                  window.setTimeout(() => setCutucando(false), 500);
                  cutucar.mutate(tarefa.id, {
                    onSuccess: () => toast.success('Cutucada enviada 👀'),
                    onError: (e) => toast.warning(e instanceof Error ? e.message : 'Não deu pra cutucar agora.'),
                  });
                }}
                className={btnAcao}
              >
                <Pointer className={cn('h-4 w-4', cutucando && 'cutucada-balanca')} />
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
              <Star key={String(tarefa.prioridade)} className={cn('h-4 w-4', tarefa.prioridade && 'check-pop')} fill={tarefa.prioridade ? 'currentColor' : 'none'} />
            </button>
          </>
        )}

        {feita && tarefa.grupo_id && (
          <button
            type="button"
            aria-label={minhaReacao ? 'Tirar reação' : 'Reagir com coração'}
            title="Reagir ❤️"
            onClick={() => {
              if (!minhaReacao) setCoracaoKey((k) => k + 1);
              alternarReacao.mutate(
                { tarefaId: tarefa.id, minha: minhaReacao },
                { onError: () => toast.error('Não consegui reagir agora.') },
              );
            }}
            className={cn(btnAcao, 'relative gap-1 px-2', minhaReacao && 'text-pink-500 hover:text-pink-500')}
          >
            {coracaoKey > 0 && (
              <Heart
                key={coracaoKey}
                aria-hidden
                className="coracao-flutua pointer-events-none absolute left-1/2 top-0 h-4 w-4 -translate-x-1/2 text-pink-500"
                fill="currentColor"
              />
            )}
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
            onClick={() => sairE(() => excluir.mutate(tarefa))}
            className={cn(btnAcao, 'hover:bg-destructive/10 hover:text-destructive')}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {adiando && !feita && (
        <div className="anim-sobe mt-2 flex flex-wrap gap-2">
          {([
            ['mais1h', '+1h'],
            ['amanha', 'Amanhã'],
            ['segunda', 'Segunda'],
          ] as [DestinoAdiar, string][]).map(([destino, rotulo]) => (
            <button
              key={destino}
              type="button"
              onClick={() => adiarPara(destino)}
              className="press min-h-11 rounded-full bg-secondary px-4 text-xs font-medium text-foreground"
            >
              {rotulo}
            </button>
          ))}
        </div>
      )}

      <Modal isOpen={detalheAberto} onClose={() => setDetalheAberto(false)} title="Compromisso">
        <div className="space-y-4">
          {fotoUrl && (
            <button type="button" onClick={() => setFotoAberta(true)} className="block w-full" aria-label="Ampliar foto">
              <img src={fotoUrl} alt={tarefa.titulo} className="max-h-56 w-full rounded-2xl object-cover" />
            </button>
          )}

          {!editando ? (
            <>
              <div>
                <p className={cn('text-base font-semibold leading-snug', feita && 'line-through opacity-70')}>
                  {tarefa.titulo}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {feita
                    ? `Concluída${nomeConcluiu ? ` por ${nomeConcluiu}` : ''}${tarefa.feito_em ? ` em ${dataHora(tarefa.feito_em)}` : ''}`
                    : atrasada ? 'Atrasada — bora resolver hoje? 💛' : 'Pendente'}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-secondary/60 px-3 py-2">
                  <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Data</dt>
                  <dd className="font-medium">{formatarData(tarefa.data)}{tarefa.hora ? ` · ${tarefa.hora.slice(0, 5)}` : ''}</dd>
                </div>
                <div className="rounded-xl bg-secondary/60 px-3 py-2">
                  <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Onde</dt>
                  <dd className="font-medium">{grupo ? grupo.nome : 'Pessoal'}</dd>
                </div>
                {recorrencia && (
                  <div className="rounded-xl bg-secondary/60 px-3 py-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Repete</dt>
                    <dd className="font-medium">{recorrencia}</dd>
                  </div>
                )}
                {(tarefa.adiamentos ?? 0) > 0 && (
                  <div className="rounded-xl bg-secondary/60 px-3 py-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Adiada</dt>
                    <dd className="font-medium">{tarefa.adiamentos}×</dd>
                  </div>
                )}
                {autor && tarefa.dono_id !== user?.id && (
                  <div className="rounded-xl bg-secondary/60 px-3 py-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Criada por</dt>
                    <dd className="font-medium">{autor.nome_exibicao}</dd>
                  </div>
                )}
                <div className="rounded-xl bg-secondary/60 px-3 py-2">
                  <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Criada em</dt>
                  <dd className="font-medium">{dataHora(tarefa.created_at)}</dd>
                </div>
              </dl>

              {(tarefa.prioridade || tarefa.urgente || tarefa.importante) && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {tarefa.prioridade && <span className="rounded-full bg-amber-400/20 px-2.5 py-1 font-medium text-amber-600 dark:text-amber-300">⭐ prioridade</span>}
                  {tarefa.urgente && <span className="rounded-full bg-red-500/15 px-2.5 py-1 font-medium text-red-500">urgente</span>}
                  {tarefa.importante && <span className="rounded-full bg-sky-500/15 px-2.5 py-1 font-medium text-sky-500">importante</span>}
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => { setDetalheAberto(false); feita ? reabrir.mutate(tarefa) : concluir.mutate(tarefa); }}
                  className="press flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-marca px-4 text-sm font-semibold text-white"
                >
                  {feita ? <><RotateCcw className="h-4 w-4" /> Reabrir</> : <><Check className="h-4 w-4" strokeWidth={3} /> Concluir</>}
                </button>

                {!feita && (
                  <div className="grid grid-cols-3 gap-2">
                    {([
                      ['mais1h', 'Adiar +1h'],
                      ['amanha', 'Amanhã'],
                      ['segunda', 'Segunda'],
                    ] as [DestinoAdiar, string][]).map(([destino, rotulo]) => (
                      <button
                        key={destino}
                        type="button"
                        onClick={() => { setDetalheAberto(false); adiarPara(destino); }}
                        className="press flex min-h-11 items-center justify-center gap-1 rounded-xl bg-secondary px-2 text-xs font-medium"
                      >
                        <CalendarClock className="h-3.5 w-3.5" /> {rotulo}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setEditando(true)} className="press flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-secondary px-2 text-xs font-medium">
                    <Pencil className="h-3.5 w-3.5" /> Editar
                  </button>
                  {!feita && (
                    <button
                      type="button"
                      onClick={alternarPrioridade}
                      className={cn('press flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-secondary px-2 text-xs font-medium', tarefa.prioridade && 'text-amber-500')}
                    >
                      <Star className="h-3.5 w-3.5" fill={tarefa.prioridade ? 'currentColor' : 'none'} />
                      {tarefa.prioridade ? 'Tirar prioridade' : 'Priorizar'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={enviandoFoto}
                    onClick={() => fotoInputRef.current?.click()}
                    className={cn('press flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-secondary px-2 text-xs font-medium', enviandoFoto && 'animate-pulse')}
                  >
                    <Camera className="h-3.5 w-3.5" /> {tarefa.foto_path ? 'Trocar foto' : 'Anexar foto'}
                  </button>
                  {!feita && tarefa.grupo_id && outrosNoGrupo.length > 0 && (
                    <button
                      type="button"
                      disabled={cutucar.isPending}
                      onClick={() => cutucar.mutate(tarefa.id, {
                        onSuccess: () => toast.success('Cutucada enviada 👀'),
                        onError: (e) => toast.warning(e instanceof Error ? e.message : 'Não deu pra cutucar agora.'),
                      })}
                      className="press flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-secondary px-2 text-xs font-medium"
                    >
                      <Pointer className="h-3.5 w-3.5" /> Cutucar grupo
                    </button>
                  )}
                  {feita && tarefa.grupo_id && (
                    <button
                      type="button"
                      onClick={() => alternarReacao.mutate(
                        { tarefaId: tarefa.id, minha: minhaReacao },
                        { onError: () => toast.error('Não consegui reagir agora.') },
                      )}
                      className={cn('press flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-secondary px-2 text-xs font-medium', minhaReacao && 'text-pink-500')}
                    >
                      <Heart className="h-3.5 w-3.5" fill={minhaReacao ? 'currentColor' : 'none'} />
                      {minhaReacao ? 'Tirar coração' : 'Reagir ❤️'}{reacoesDaTarefa.length > 0 ? ` (${reacoesDaTarefa.length})` : ''}
                    </button>
                  )}
                </div>

                {podeExcluir && (
                  confirmandoExcluir ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => { setDetalheAberto(false); sairE(() => excluir.mutate(tarefa)); }}
                        className="press flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-destructive px-2 text-xs font-semibold text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Excluir mesmo
                      </button>
                      <button type="button" onClick={() => setConfirmandoExcluir(false)} className="press min-h-11 flex-1 rounded-xl bg-secondary px-2 text-xs font-medium">
                        Voltar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmandoExcluir(true)}
                      className="press flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-medium text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Excluir compromisso
                    </button>
                  )
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">Título</span>
                <input
                  value={tituloEdit}
                  onChange={(e) => setTituloEdit(e.target.value)}
                  className="min-h-11 w-full rounded-xl bg-secondary px-3 text-sm outline-none focus:ring-2 focus:ring-amber-400/60"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted-foreground">Data</span>
                  <input
                    type="date"
                    value={dataEdit}
                    onChange={(e) => setDataEdit(e.target.value)}
                    className="min-h-11 w-full rounded-xl bg-secondary px-3 text-sm outline-none focus:ring-2 focus:ring-amber-400/60"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted-foreground">Hora</span>
                  <input
                    type="time"
                    value={horaEdit}
                    onChange={(e) => setHoraEdit(e.target.value)}
                    className="min-h-11 w-full rounded-xl bg-secondary px-3 text-sm outline-none focus:ring-2 focus:ring-amber-400/60"
                  />
                </label>
              </div>
              {(dataEdit || horaEdit) && (
                <button
                  type="button"
                  onClick={() => { setDataEdit(''); setHoraEdit(''); }}
                  className="text-xs font-medium text-muted-foreground underline"
                >
                  Tirar data e hora
                </button>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={salvarEdicao}
                  disabled={atualizar.isPending}
                  className="press flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-marca px-4 text-sm font-semibold text-white disabled:opacity-60"
                >
                  <Check className="h-4 w-4" strokeWidth={3} /> Salvar
                </button>
                <button type="button" onClick={() => setEditando(false)} className="press min-h-12 flex-1 rounded-2xl bg-secondary px-4 text-sm font-medium">
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {fotoAberta && fotoUrl && (
        <div
          className="anim-fade fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-label="Foto da tarefa"
          onClick={() => setFotoAberta(false)}
        >
          <img src={fotoUrl} alt={tarefa.titulo} className="anim-sobe max-h-[85dvh] max-w-full rounded-2xl object-contain" />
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
