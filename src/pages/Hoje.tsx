import { useMemo, useState } from 'react';
import { PartyPopper, Star } from 'lucide-react';
import { useTarefas } from '../hooks/useTarefas';
import { useAuth } from '../contexts/AuthContext';
import { CapturaRapida } from '../components/CapturaRapida';
import { TarefaItem } from '../components/TarefaItem';
import { hojeISO } from '../lib/datas';
import { cn } from '../lib/utils';
import type { Tarefa } from '../types';

type Filtro = 'todas' | 'minhas' | 'nossas';

function Secao({ titulo, tarefas, totalPrioridades }: { titulo: string; tarefas: Tarefa[]; totalPrioridades: number }) {
  if (!tarefas.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</h2>
      {tarefas.map((t) => (
        <TarefaItem key={t.id} tarefa={t} totalPrioridades={totalPrioridades} />
      ))}
    </section>
  );
}

export default function Hoje() {
  const { data: tarefas, isLoading, isError } = useTarefas();
  const { user } = useAuth();
  const [filtro, setFiltro] = useState<Filtro>('todas');

  const grupos = useMemo(() => {
    const hoje = hojeISO();
    const visiveis = (tarefas ?? []).filter((t) => {
      if (filtro === 'minhas') return t.dono_id === user?.id && !t.compartilhada;
      if (filtro === 'nossas') return t.compartilhada;
      return true;
    });
    const pendentes = visiveis.filter((t) => !t.feito_em);
    return {
      prioridades: pendentes.filter((t) => t.prioridade).slice(0, 3),
      atrasadas: pendentes.filter((t) => !t.prioridade && t.data && t.data < hoje),
      deHoje: pendentes.filter((t) => !t.prioridade && t.data === hoje),
      semData: pendentes.filter((t) => !t.prioridade && !t.data),
      feitasHoje: visiveis.filter((t) => t.feito_em && t.feito_em.slice(0, 10) === hoje),
      totalPrioridades: (tarefas ?? []).filter((t) => t.prioridade && !t.feito_em).length,
      totalPendentesHoje: pendentes.filter((t) => !t.data || t.data <= hoje).length,
    };
  }, [tarefas, filtro, user?.id]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Hoje</h1>
        <p className="text-sm text-muted-foreground">
          {grupos.totalPendentesHoje === 0
            ? 'Nada pendente. Dia limpo 💛'
            : `${grupos.totalPendentesHoje} ${grupos.totalPendentesHoje === 1 ? 'coisa' : 'coisas'} pra hoje — uma de cada vez.`}
        </p>
      </div>

      <CapturaRapida />

      <div className="flex gap-2">
        {(['todas', 'minhas', 'nossas'] as Filtro[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFiltro(f)}
            className={cn(
              'rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-colors',
              filtro === f ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground hover:text-foreground',
            )}
          >
            {f}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
      {isError && (
        <p className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
          Não consegui carregar as tarefas. Confere a conexão (e se o schema novo já foi aplicado no Supabase — ver README).
        </p>
      )}

      {grupos.prioridades.length > 0 && (
        <section className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-500">
            <Star className="h-3.5 w-3.5" fill="currentColor" /> Prioridades ({grupos.prioridades.length}/3)
          </h2>
          {grupos.prioridades.map((t) => (
            <TarefaItem key={t.id} tarefa={t} totalPrioridades={grupos.totalPrioridades} />
          ))}
        </section>
      )}

      <Secao titulo="Atrasadas" tarefas={grupos.atrasadas} totalPrioridades={grupos.totalPrioridades} />
      <Secao titulo="Pra hoje" tarefas={grupos.deHoje} totalPrioridades={grupos.totalPrioridades} />
      <Secao titulo="Sem data" tarefas={grupos.semData} totalPrioridades={grupos.totalPrioridades} />
      <Secao titulo="Feitas hoje" tarefas={grupos.feitasHoje} totalPrioridades={grupos.totalPrioridades} />

      {!isLoading && grupos.totalPendentesHoje === 0 && grupos.feitasHoje.length > 0 && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <PartyPopper className="h-4 w-4 text-amber-500" /> Tudo feito por hoje. Descansa sem culpa.
        </p>
      )}
    </div>
  );
}
