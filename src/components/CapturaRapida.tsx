import { useMemo, useRef, useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { useCriarTarefa } from '../hooks/useTarefas';
import { useGrupos } from '../hooks/useGrupos';
import { hojeISO } from '../lib/datas';
import { interpretarCaptura } from '../lib/capturaNatural.ts';
import { sileo as toast } from './ui/toast/toaster';

/**
 * Captura em <5s: 1 campo, Enter, pronto. Entende texto natural
 * ("academia amanhã 7h", "remédio todo dia 8h") e mostra o que
 * entendeu antes de salvar — dá pra desligar e salvar literal.
 */
export function CapturaRapida() {
  const [titulo, setTitulo] = useState('');
  const [grupoId, setGrupoId] = useState<string>('');
  const [usarEntendido, setUsarEntendido] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const criar = useCriarTarefa();
  const { data: grupos } = useGrupos();

  const entendido = useMemo(
    () => (titulo.trim() ? interpretarCaptura(titulo) : null),
    [titulo],
  );

  const salvar = () => {
    const t = titulo.trim();
    if (!t) return;
    const usar = usarEntendido && entendido?.resumo;
    criar.mutate(
      usar
        ? {
            titulo: entendido.titulo,
            data: entendido.data ?? hojeISO(),
            hora: entendido.hora,
            recorrencia: entendido.recorrencia,
            recorrencia_dias: entendido.recorrencia_dias,
            grupo_id: grupoId || null,
          }
        : { titulo: t, data: hojeISO(), grupo_id: grupoId || null },
      {
        onSuccess: () =>
          toast.success(usar ? `Anotado: ${entendido.titulo} · ${entendido.resumo} ✓` : 'Anotado pra hoje ✓'),
        onError: () => toast.error('Não consegui salvar. Tenta de novo?'),
      },
    );
    setTitulo('');
    setUsarEntendido(true);
    inputRef.current?.focus();
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2 rounded-2xl border border-white/40 dark:border-white/10 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-2 shadow-sm">
        <input
          ref={inputRef}
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && salvar()}
          placeholder="O que precisa ser feito? Ex.: academia amanhã 7h"
          className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground"
        />
        {(grupos ?? []).length > 0 && (
          <select
            value={grupoId}
            onChange={(e) => setGrupoId(e.target.value)}
            aria-label="Destino da tarefa"
            className="min-h-11 max-w-28 shrink-0 rounded-xl bg-secondary px-2 text-xs text-foreground outline-none"
          >
            <option value="">Só minha</option>
            {(grupos ?? []).map((g) => (
              <option key={g.id} value={g.id}>{g.nome}</option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={salvar}
          disabled={!titulo.trim() || criar.isPending}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-40"
          aria-label="Adicionar tarefa"
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>
      {entendido?.resumo && (
        <button
          type="button"
          onClick={() => setUsarEntendido((v) => !v)}
          aria-pressed={usarEntendido}
          className="flex min-h-11 w-full items-center gap-1.5 rounded-xl px-2 text-left text-xs text-muted-foreground"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          {usarEntendido ? (
            <span>Entendi: <strong className="text-foreground">{entendido.titulo}</strong> · {entendido.resumo} — toca pra salvar literal</span>
          ) : (
            <span>Salvar literal, sem interpretar — toca pra usar “{entendido.resumo}”</span>
          )}
        </button>
      )}
    </div>
  );
}
