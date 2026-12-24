import { useMemo, useState } from 'react';
import { Repeat } from 'lucide-react';
import { useTarefas } from '../hooks/useTarefas';
import { TarefaItem } from '../components/TarefaItem';
import { ModelosRotina } from '../components/ModelosRotina';
import { formatarData, hojeISO, somarDias } from '../lib/datas';
import { cn } from '../lib/utils';
import { useFlip } from '../hooks/useFlip';
import { SkeletonTarefas } from '../components/ui/Skeleton';
import type { Tarefa } from '../types';

type Visao = 'semana' | 'eisenhower';

const QUADRANTES: { titulo: string; dica: string; filtro: (t: Tarefa) => boolean }[] = [
  { titulo: 'Fazer agora', dica: 'urgente + importante', filtro: (t) => t.urgente && t.importante },
  { titulo: 'Planejar', dica: 'importante, sem pressa', filtro: (t) => !t.urgente && t.importante },
  { titulo: 'Delegar / rápido', dica: 'urgente, pouco importante', filtro: (t) => t.urgente && !t.importante },
  { titulo: 'Evitar', dica: 'nem urgente, nem importante', filtro: (t) => !t.urgente && !t.importante },
];

export default function Rotina() {
  const { data: tarefas, isLoading } = useTarefas();
  const [visao, setVisao] = useState<Visao>('semana');
  const listaRef = useFlip<HTMLDivElement>();

  const { dias, recorrentes, pendentes, totalPrioridades } = useMemo(() => {
    const hoje = hojeISO();
    const pend = (tarefas ?? []).filter((t) => !t.feito_em);
    return {
      dias: Array.from({ length: 7 }, (_, i) => {
        const data = somarDias(hoje, i);
        return { data, tarefas: pend.filter((t) => t.data === data) };
      }),
      recorrentes: pend.filter((t) => t.recorrencia !== 'nenhuma'),
      pendentes: pend,
      totalPrioridades: pend.filter((t) => t.prioridade).length,
    };
  }, [tarefas]);

  return (
    <div ref={listaRef} className="mx-auto max-w-2xl space-y-7 lg:max-w-none">
      <div>
        <h1 className="font-serif text-[30px] lg:text-4xl font-medium leading-tight tracking-tight">Rotina</h1>
        <p className="text-sm text-muted-foreground">A semana de relance, sem virar planilha.</p>
      </div>

      <div className="flex gap-2">
        {(['semana', 'eisenhower'] as Visao[]).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setVisao(v)}
            className={cn(
              'press min-h-11 rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-colors',
              visao === v ? 'bg-marca text-white' : 'bg-secondary text-muted-foreground hover:text-foreground',
            )}
          >
            {v === 'semana' ? 'Semana' : 'Eisenhower'}
          </button>
        ))}
      </div>

      {isLoading && <SkeletonTarefas />}

      {visao === 'semana' && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
          {dias.map(({ data, tarefas: doDia }) => (
            <section key={data} className="space-y-2.5 rounded-2xl border border-border/40 bg-card/30 p-4 backdrop-blur-xl lg:min-h-40">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground capitalize">
                {formatarData(data)}
                {doDia.length > 0 && <span className="normal-case"> · {doDia.length}</span>}
              </h2>
              {doDia.length === 0 ? (
                <p className="text-xs text-muted-foreground/60">livre</p>
              ) : (
                doDia.map((t, i) => (
                  <TarefaItem key={t.id} tarefa={t} totalPrioridades={totalPrioridades} mostrarData={false} indice={i} />
                ))
              )}
            </section>
          ))}
          </div>

          {recorrentes.length > 0 && (
            <section className="space-y-2.5 pt-3">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Repeat className="h-3.5 w-3.5" /> Recorrentes ativas
              </h2>
              {recorrentes.map((t, i) => (
                <TarefaItem key={t.id} tarefa={t} totalPrioridades={totalPrioridades} indice={i} />
              ))}
              <p className="text-xs text-muted-foreground">
                Ao concluir uma recorrente, a próxima ocorrência nasce sozinha.
              </p>
            </section>
          )}
        </>
      )}

      <ModelosRotina />

      {visao === 'eisenhower' && (
        <div className="grid gap-4 lg:grid-cols-2 xl:gap-6">
          {QUADRANTES.map((q) => {
            const lista = pendentes.filter(q.filtro);
            return (
              <section key={q.titulo} className="space-y-2.5 rounded-3xl border border-border/40 bg-card/30 p-5 backdrop-blur-xl lg:min-h-72 lg:p-6">
                <h2 className="font-serif text-base font-medium">
                  {q.titulo} <span className="text-xs font-normal text-muted-foreground">· {q.dica}</span>
                </h2>
                {lista.length === 0 ? (
                  <p className="text-xs text-muted-foreground/60">vazio</p>
                ) : (
                  lista.map((t, i) => (
                    <TarefaItem key={t.id} tarefa={t} totalPrioridades={totalPrioridades} indice={i} />
                  ))
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
