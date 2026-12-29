import { useMemo, useState } from 'react';
import { PartyPopper, Star } from 'lucide-react';
import { useTarefas } from '../hooks/useTarefas';
import { useGrupos } from '../hooks/useGrupos';
import { useAuth } from '../contexts/AuthContext';
import { CapturaRapida } from '../components/CapturaRapida';
import { AtalhoNotificacoes, AvisosCutucadas, CardAtivarPush, MuralGrupo, StreakBadge } from '../components/Fase2Cards';
import { TarefaItem } from '../components/TarefaItem';
import { hojeISO } from '../lib/datas';
import { useFlip } from '../hooks/useFlip';
import { SkeletonTarefas } from '../components/ui/Skeleton';
import { cn } from '../lib/utils';
import type { Tarefa } from '../types';

/** 'todas' | 'minhas' (pessoais) | id de um grupo. */
type Filtro = string;

function Secao({ titulo, tarefas, totalPrioridades }: { titulo: string; tarefas: Tarefa[]; totalPrioridades: number }) {
  if (!tarefas.length) return null;
  return (
    <section className="space-y-2.5">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</h2>
      {tarefas.map((t, i) => (
        <TarefaItem key={t.id} tarefa={t} totalPrioridades={totalPrioridades} indice={i} />
      ))}
    </section>
  );
}

export default function Hoje() {
  const { data: tarefas, isLoading, isError } = useTarefas();
  const { data: gruposDoUsuario } = useGrupos();
  const { user } = useAuth();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const listaRef = useFlip<HTMLDivElement>();

  const grupos = useMemo(() => {
    const hoje = hojeISO();
    const visiveis = (tarefas ?? []).filter((t) => {
      if (filtro === 'minhas') return t.grupo_id === null && t.dono_id === user?.id;
      if (filtro !== 'todas') return t.grupo_id === filtro;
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
    <div ref={listaRef} className="mx-auto grid max-w-2xl gap-7 xl:max-w-none xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start xl:gap-10">
      <div className="order-1 xl:col-span-2">
        <div className="flex items-start justify-between gap-3">
          <h1 className="font-serif text-[30px] font-medium leading-tight tracking-tight lg:text-4xl">Hoje</h1>
          <AtalhoNotificacoes />
        </div>
        <p className="text-sm text-muted-foreground">
          {grupos.totalPendentesHoje === 0
            ? 'Nada pendente. Dia limpo 💛'
            : `${grupos.totalPendentesHoje} ${grupos.totalPendentesHoje === 1 ? 'coisa' : 'coisas'} pra hoje — uma de cada vez.`}
        </p>
      </div>

      <aside className="order-2 space-y-4 xl:sticky xl:top-24 xl:col-start-2 xl:row-start-2">
        <div className="hidden rounded-2xl border border-border/50 bg-card/45 p-5 backdrop-blur-xl xl:block">
          <h2 className="font-serif text-lg font-medium">Resumo do dia</h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-muted-foreground">Prioridades</dt><dd className="font-serif text-2xl">{grupos.prioridades.length}/3</dd></div>
            <div><dt className="text-muted-foreground">Pra hoje</dt><dd className="font-serif text-2xl">{grupos.deHoje.length}</dd></div>
            <div><dt className="text-muted-foreground">Atrasadas</dt><dd className="font-serif text-2xl">{grupos.atrasadas.length}</dd></div>
            <div><dt className="text-muted-foreground">Feitas hoje</dt><dd className="font-serif text-2xl">{grupos.feitasHoje.length}</dd></div>
          </dl>
          <div className="mt-4 border-t border-border/50 pt-4"><StreakBadge /></div>
        </div>
        <div className="xl:hidden"><StreakBadge /></div>
        <AvisosCutucadas />
        <CardAtivarPush />
        {(() => {
          const g = (gruposDoUsuario ?? []).find((x) => x.id === filtro);
          return g ? <MuralGrupo grupo={g} /> : null;
        })()}
      </aside>

      <div className="order-3 min-w-0 space-y-7 xl:col-start-1 xl:row-start-2">
      <CapturaRapida />

      <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {[
          { id: 'todas', rotulo: 'Todas' },
          { id: 'minhas', rotulo: 'Só minhas' },
          ...(gruposDoUsuario ?? []).map((g) => ({ id: g.id, rotulo: g.nome })),
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFiltro(f.id)}
            className={cn(
              'press flex min-h-11 shrink-0 items-center rounded-full px-3 text-xs font-medium transition-colors',
              filtro === f.id ? 'bg-marca text-white' : 'bg-secondary text-muted-foreground hover:text-foreground',
            )}
          >
            {f.rotulo}
          </button>
        ))}
      </div>

      {isLoading && <SkeletonTarefas />}
      {isError && (
        <p className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
          Não consegui carregar as tarefas. Confere a conexão (e se o schema novo já foi aplicado no Supabase — ver README).
        </p>
      )}

      {grupos.prioridades.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-500">
            <Star className="h-3.5 w-3.5" fill="currentColor" /> Prioridades ({grupos.prioridades.length}/3)
          </h2>
          {grupos.prioridades.map((t, i) => (
            <TarefaItem key={t.id} tarefa={t} totalPrioridades={grupos.totalPrioridades} indice={i} />
          ))}
        </section>
      )}

      <Secao titulo="Atrasadas" tarefas={grupos.atrasadas} totalPrioridades={grupos.totalPrioridades} />
      <Secao titulo="Pra hoje" tarefas={grupos.deHoje} totalPrioridades={grupos.totalPrioridades} />
      <Secao titulo="Sem data" tarefas={grupos.semData} totalPrioridades={grupos.totalPrioridades} />
      <Secao titulo="Feitas hoje" tarefas={grupos.feitasHoje} totalPrioridades={grupos.totalPrioridades} />

      {!isLoading && grupos.totalPendentesHoje === 0 && grupos.feitasHoje.length > 0 && (
        <p className="anim-item flex items-center gap-2 text-sm text-muted-foreground">
          <PartyPopper className="h-4 w-4 text-amber-500" /> Tudo feito por hoje. Descansa sem culpa.
        </p>
      )}
      </div>
    </div>
  );
}
