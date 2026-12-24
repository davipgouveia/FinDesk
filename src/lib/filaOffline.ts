import type { Tarefa } from '../types';

/**
 * Fila de sincronização offline das tarefas.
 *
 * Sem internet, criar/concluir/adiar/editar/excluir tarefa não falha:
 * a mudança entra na tela na hora (otimista) e a operação fica guardada
 * aqui (localStorage) pra ser enviada ao Supabase quando a conexão
 * voltar. A ordem é preservada — criar e concluir a mesma tarefa
 * offline sincroniza nessa ordem.
 */
export type OperacaoOffline =
  | { id: string; tipo: 'criar'; tarefa: Tarefa; criadoEm: string }
  | { id: string; tipo: 'atualizar'; tarefaId: string; patch: Partial<Tarefa>; criadoEm: string }
  | { id: string; tipo: 'concluir'; tarefa: Tarefa; concluidaPor: string | null; criadoEm: string }
  | { id: string; tipo: 'excluir'; tarefaId: string; criadoEm: string };

const CHAVE = 'hoje-vai-fila-offline';
const EVENTO = 'hoje-vai-fila-mudou';

export function lerFila(): OperacaoOffline[] {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

function gravarFila(fila: OperacaoOffline[]) {
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(fila));
  } catch {
    /* armazenamento cheio/indisponível: a operação segue só na tela */
  }
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: fila.length }));
}

export function enfileirar(op: OperacaoOffline) {
  gravarFila([...lerFila(), op]);
}

export function removerDaFila(id: string) {
  gravarFila(lerFila().filter((op) => op.id !== id));
}

export function pendentesOffline(): number {
  return lerFila().length;
}

/** Avisa (com a nova contagem) sempre que a fila muda. */
export function aoMudarFila(fn: (pendentes: number) => void): () => void {
  const ouvinte = (e: Event) => fn((e as CustomEvent<number>).detail ?? pendentesOffline());
  window.addEventListener(EVENTO, ouvinte);
  return () => window.removeEventListener(EVENTO, ouvinte);
}

export const novoId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

/** Erro de rede (sem conexão/servidor inalcançável), não erro do banco. */
export function ehErroDeRede(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (e instanceof TypeError) return true; // fetch falhou
  const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? '');
  return /failed to fetch|network|load failed|fetch failed/i.test(msg);
}
