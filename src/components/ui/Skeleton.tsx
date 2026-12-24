import { cn } from '../../lib/utils';

/** Placeholder suave enquanto carrega (shimmer discreto, sem pular layout). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('skeleton rounded-2xl', className)} />;
}

/** Lista de tarefas carregando: 3 cards fantasma no formato do item. */
export function SkeletonTarefas({ linhas = 3 }: { linhas?: number }) {
  return (
    <div className="space-y-2.5" role="status" aria-label="Carregando tarefas">
      {Array.from({ length: linhas }, (_, i) => (
        <div
          key={i}
          className="anim-item flex items-center gap-3 rounded-2xl border border-border/40 bg-card/35 px-3 py-3"
          style={{ '--i': i } as React.CSSProperties}
        >
          <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3 rounded-md" />
            <Skeleton className="h-3 w-1/3 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}
