import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Check, Flame, Pencil, Pin, Pointer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useGrupos } from '../hooks/useGrupos';
import { useTarefas } from '../hooks/useTarefas';
import { useAtualizarRecado, useCutucadas, useMarcarCutucadasLidas } from '../hooks/useFase2';
import { calcularStreak } from '../lib/streak';
import { ativarPush, estadoPush, type EstadoPush } from '../lib/push';
import { Button } from './ui/Button';
import { sileo as toast } from './ui/toast/toaster';
import type { GrupoCompleto } from '../types';

const cardCls =
  'rounded-2xl border border-border/50 bg-card/45 backdrop-blur-xl p-5';

/** 🔥 Sequência de dias com pelo menos uma tarefa feita. */
export function StreakBadge() {
  const { data: tarefas } = useTarefas();
  if (!tarefas?.length) return null;
  const { atual, recorde, fezHoje } = calcularStreak(tarefas);
  if (atual === 0 && recorde === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span className="text-marca inline-flex items-center gap-1 font-semibold">
        <Flame className="pulso-suave h-4 w-4" fill="currentColor" />
        <span key={atual} className="numero-pop">{atual}</span> {atual === 1 ? 'dia' : 'dias'} seguidos
      </span>
      <span className="text-muted-foreground">
        {fezHoje ? 'hoje já conta 💛' : 'faz uma coisinha hoje pra manter 🔥'}
        {recorde > atual ? ` · recorde: ${recorde}` : ''}
      </span>
    </p>
  );
}

/** Cutucadas recebidas e não lidas (aviso dentro do app, com ou sem push). */
export function AvisosCutucadas() {
  const { user } = useAuth();
  const { data: cutucadas } = useCutucadas();
  const { data: tarefas } = useTarefas();
  const { data: grupos } = useGrupos();
  const marcarLidas = useMarcarCutucadasLidas();

  const recebidas = (cutucadas ?? []).filter((c) => c.para_id === user?.id && !c.lida_em);
  if (!recebidas.length) return null;

  const nomeDe = (id: string) =>
    grupos?.flatMap((g) => g.membros).find((m) => m.usuario_id === id)?.nome_exibicao ?? 'Alguém';

  return (
    <div className={`anim-sobe ${cardCls} space-y-2 ring-1 ring-pink-400/50`}>
      {recebidas.slice(0, 3).map((c) => {
        const tarefa = tarefas?.find((t) => t.id === c.tarefa_id);
        return (
          <p key={c.id} className="flex items-center gap-2 text-sm">
            <Pointer className="cutucada-balanca h-4 w-4 shrink-0 text-pink-500" />
            <span className="min-w-0 flex-1">
              <strong>{nomeDe(c.de_id)}</strong> te cutucou 👀
              {tarefa ? <> — “{tarefa.titulo}”, e aí?</> : null}
            </span>
          </p>
        );
      })}
      <Button
        size="sm"
        variant="secondary"
        className="min-h-11"
        onClick={() => marcarLidas.mutate(recebidas.map((c) => c.id))}
      >
        <Check className="mr-1 h-4 w-4" /> Vi, hoje vai
      </Button>
    </div>
  );
}

/** Muralzinho: recado fixo do grupo, editável por qualquer membro. */
export function MuralGrupo({ grupo }: { grupo: GrupoCompleto }) {
  const { user } = useAuth();
  const atualizar = useAtualizarRecado();
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(grupo.recado ?? '');
  useEffect(() => setTexto(grupo.recado ?? ''), [grupo.recado]);

  const autor = grupo.membros.find((m) => m.usuario_id === grupo.recado_por);

  if (!grupo.recado && !editando) {
    return (
      <button
        type="button"
        onClick={() => setEditando(true)}
        className="flex min-h-11 w-full items-center gap-2 rounded-2xl border border-dashed border-muted-foreground/30 px-4 text-left text-sm text-muted-foreground"
      >
        <Pin className="h-4 w-4 shrink-0" /> Deixar um recadinho no mural do grupo…
      </button>
    );
  }

  return (
    <div className={`${cardCls} space-y-2`}>
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <Pin className="h-3.5 w-3.5 text-pink-500" /> Mural · {grupo.nome}
      </p>
      {editando ? (
        <>
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value.slice(0, 280))}
            rows={2}
            autoFocus
            placeholder="Ex.: semana de prova, pega leve comigo 💛"
            className="w-full rounded-xl bg-secondary px-3 py-2 text-base outline-none"
            aria-label="Recado do grupo"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              className="min-h-11"
              disabled={atualizar.isPending}
              onClick={() =>
                atualizar.mutate(
                  { grupoId: grupo.id, recado: texto },
                  {
                    onSuccess: () => { setEditando(false); toast.success('Recado no mural 📌'); },
                    onError: () => toast.error('Não consegui salvar o recado.'),
                  },
                )
              }
            >
              Salvar recado
            </Button>
            <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setEditando(false)}>
              Cancelar
            </Button>
          </div>
        </>
      ) : (
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 text-sm">
            {grupo.recado}
            {autor && (
              <span className="block text-xs text-muted-foreground">
                — {autor.usuario_id === user?.id ? 'você' : autor.nome_exibicao}
              </span>
            )}
          </p>
          <button
            type="button"
            aria-label="Editar recado do grupo"
            onClick={() => setEditando(true)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary"
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/** Convite pra ativar push (só aparece se dá pra ativar e ainda não ativou). */
export function CardAtivarPush() {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [dispensado, setDispensado] = useState(
    () => localStorage.getItem('hoje-vai:push-dispensado') === '1',
  );
  useEffect(() => { void estadoPush().then(setEstado); }, []);

  if (dispensado || estado !== 'desativado') return null;
  return (
    <div className={`anim-item ${cardCls} space-y-2`}>
      <p className="flex items-center gap-2 text-sm font-medium">
        <BellRing className="h-4 w-4 text-amber-500" /> Quer ser lembrado(a) de verdade?
      </p>
      <p className="text-sm text-muted-foreground">
        Com as notificações ativadas, eu aviso na hora da tarefa, mando o resumo da
        manhã e te conto quando te cutucarem — mesmo com o app fechado.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          className="min-h-11"
          onClick={async () => {
            try {
              await ativarPush();
              setEstado('ativado');
              toast.success('Notificações ativadas 🔔');
            } catch (e) {
              toast.warning(e instanceof Error ? e.message : 'Não deu pra ativar agora.');
            }
          }}
        >
          Ativar notificações
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="min-h-11"
          onClick={() => {
            localStorage.setItem('hoje-vai:push-dispensado', '1');
            setDispensado(true);
          }}
        >
          Agora não
        </Button>
      </div>
    </div>
  );
}

/** Atalho no topo da tela Hoje: sino pra ativar as notificações sem
 *  precisar caçar nas Configurações. Some quando já está ativado. */
export function AtalhoNotificacoes() {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  useEffect(() => { void estadoPush().then(setEstado); }, []);

  if (estado !== 'desativado' && estado !== 'negado') return null;
  const negado = estado === 'negado';
  const cls =
    'press relative flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-400/10 px-3 text-xs font-medium text-amber-600 dark:text-amber-300';

  if (negado) {
    return (
      <Link to="/configuracoes" className={cls} aria-label="Notificações bloqueadas — ver como liberar">
        <BellOff className="h-4 w-4" /> Notificações bloqueadas
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={cls}
      aria-label="Ativar notificações"
      onClick={async () => {
        try {
          await ativarPush();
          setEstado('ativado');
          toast.success('Notificações ativadas 🔔');
        } catch (e) {
          void estadoPush().then(setEstado);
          toast.warning(e instanceof Error ? e.message : 'Não deu pra ativar agora.');
        }
      }}
    >
      <Bell className="h-4 w-4" /> Ativar notificações
      <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-red-500" aria-hidden />
    </button>
  );
}
