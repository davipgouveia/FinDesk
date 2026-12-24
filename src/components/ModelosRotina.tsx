import { useMemo, useState } from 'react';
import { LayoutTemplate, Play, Plus, Trash2, Users } from 'lucide-react';
import { useGrupos } from '../hooks/useGrupos';
import { useTarefas } from '../hooks/useTarefas';
import { useAplicarModelo, useCriarModelo, useExcluirModelo, useModelos } from '../hooks/useFase2';
import { useAuth } from '../contexts/AuthContext';
import { hojeISO } from '../lib/datas';
import { Button } from './ui/Button';
import { Skeleton } from './ui/Skeleton';
import { sileo as toast } from './ui/toast/toaster';
import type { Modelo } from '../types';

const cardCls =
  'rounded-2xl border border-border/60 bg-card/60 backdrop-blur-xl p-4 shadow-sm';

/**
 * Modelos de rotina: salva as tarefas pendentes de hoje (pessoais ou
 * de um grupo) como modelo e aplica com um toque pra hoje/amanhã.
 */
export function ModelosRotina() {
  const { user } = useAuth();
  const { data: modelos, isLoading } = useModelos();
  const { data: tarefas } = useTarefas();
  const { data: grupos } = useGrupos();
  const criar = useCriarModelo();
  const excluir = useExcluirModelo();
  const aplicar = useAplicarModelo();

  const [nome, setNome] = useState('');
  const [grupoId, setGrupoId] = useState<string>('');

  const base = useMemo(() => {
    const hoje = hojeISO();
    return (tarefas ?? []).filter(
      (t) =>
        !t.feito_em &&
        (!t.data || t.data <= hoje) &&
        (grupoId ? t.grupo_id === grupoId : t.grupo_id === null && t.dono_id === user?.id),
    );
  }, [tarefas, grupoId, user?.id]);

  const salvarModelo = () => {
    if (!nome.trim() || !base.length) return;
    criar.mutate(
      {
        nome: nome.trim(),
        grupoId: grupoId || null,
        itens: base.map((t) => ({
          titulo: t.titulo,
          hora: t.hora,
          recorrencia: t.recorrencia,
          recorrencia_dias: t.recorrencia_dias,
          urgente: t.urgente,
          importante: t.importante,
        })),
      },
      {
        onSuccess: () => { toast.success('Modelo salvo 🗂️'); setNome(''); },
        onError: () => toast.error('Não consegui salvar o modelo.'),
      },
    );
  };

  const aplicarModelo = (modelo: Modelo, quando: 'hoje' | 'amanha') =>
    aplicar.mutate(
      { modelo, quando },
      {
        onSuccess: (n) =>
          toast.success(`${n} ${n === 1 ? 'tarefa criada' : 'tarefas criadas'} pra ${quando === 'hoje' ? 'hoje' : 'amanhã'} ✓`),
        onError: () => toast.error('Não consegui aplicar o modelo.'),
      },
    );

  return (
    <section className="space-y-3 pt-2">
      <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <LayoutTemplate className="h-3.5 w-3.5" /> Modelos de rotina
      </h2>

      {isLoading && <Skeleton className="h-24 w-full" />}

      <div className="grid items-start gap-4 md:grid-cols-2">
      {(modelos ?? []).map((modelo) => {
        const grupo = modelo.grupo_id ? grupos?.find((g) => g.id === modelo.grupo_id) : undefined;
        const podeExcluir = modelo.dono_id === user?.id || grupo?.meu_papel === 'dono';
        return (
          <div key={modelo.id} className={`${cardCls} space-y-2`}>
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 truncate text-sm font-medium">{modelo.nome}</p>
              {grupo && (
                <span className="inline-flex items-center gap-1 text-[11px] text-pink-500">
                  <Users className="h-3 w-3" /> {grupo.nome}
                </span>
              )}
              {podeExcluir && (
                <button
                  type="button"
                  aria-label={`Excluir modelo ${modelo.nome}`}
                  onClick={() => excluir.mutate(modelo.id)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {modelo.itens.map((i) => i.titulo).join(' · ') || 'sem itens'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" className="min-h-11" disabled={aplicar.isPending} onClick={() => aplicarModelo(modelo, 'hoje')}>
                <Play className="mr-1 h-4 w-4" /> Aplicar pra hoje
              </Button>
              <Button size="sm" variant="secondary" className="min-h-11" disabled={aplicar.isPending} onClick={() => aplicarModelo(modelo, 'amanha')}>
                Pra amanhã
              </Button>
            </div>
          </div>
        );
      })}
      </div>

      <div className={`${cardCls} space-y-3`}>
        <p className="text-sm font-medium">Salvar o dia como modelo</p>
        <p className="text-xs text-muted-foreground">
          Pega as tarefas pendentes de hoje ({base.length} no destino escolhido) e guarda
          pra reaplicar com um toque — rotina da manhã, faxina de sábado…
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome do modelo (ex.: manhã de semana)"
            aria-label="Nome do modelo"
            className="min-h-11 min-w-0 flex-1 rounded-xl bg-secondary px-3 text-base outline-none placeholder:text-muted-foreground"
          />
          {(grupos ?? []).length > 0 && (
            <select
              value={grupoId}
              onChange={(e) => setGrupoId(e.target.value)}
              aria-label="Destino do modelo"
              className="min-h-11 shrink-0 rounded-xl bg-secondary px-2 text-sm outline-none"
            >
              <option value="">Só meu</option>
              {(grupos ?? []).map((g) => (
                <option key={g.id} value={g.id}>{g.nome}</option>
              ))}
            </select>
          )}
          <Button className="min-h-11" disabled={!nome.trim() || !base.length || criar.isPending} onClick={salvarModelo}>
            <Plus className="mr-1 h-4 w-4" /> Salvar
          </Button>
        </div>
        {!base.length && (
          <p className="text-xs text-muted-foreground">
            Nenhuma tarefa pendente de hoje nesse destino pra virar modelo ainda.
          </p>
        )}
      </div>
    </section>
  );
}
