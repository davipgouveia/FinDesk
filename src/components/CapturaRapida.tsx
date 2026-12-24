import { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useCriarTarefa } from '../hooks/useTarefas';
import { hojeISO } from '../lib/datas';
import { sileo as toast } from './ui/toast/toaster';

/**
 * Captura em <5s: 1 campo, Enter, pronto. Cai em "hoje".
 * Detalhe (data, recorrência, nossa…) é na tela Capturar — opcional.
 */
export function CapturaRapida() {
  const [titulo, setTitulo] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const criar = useCriarTarefa();

  const salvar = () => {
    const t = titulo.trim();
    if (!t) return;
    criar.mutate(
      { titulo: t, data: hojeISO() },
      {
        onSuccess: () => toast.success('Anotado pra hoje ✓'),
        onError: () => toast.error('Não consegui salvar. Tenta de novo?'),
      },
    );
    setTitulo('');
    inputRef.current?.focus();
  };

  return (
    <div className="flex items-center gap-2 rounded-2xl border border-white/40 dark:border-white/10 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-2 shadow-sm">
      <input
        ref={inputRef}
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && salvar()}
        placeholder="O que precisa ser feito? Escreve e aperta Enter…"
        className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground"
      />
      <button
        type="button"
        onClick={salvar}
        disabled={!titulo.trim() || criar.isPending}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-40"
        aria-label="Adicionar tarefa pra hoje"
      >
        <Plus className="h-5 w-5" />
      </button>
    </div>
  );
}
