import type { Tarefa } from '../types';

/** Data local de hoje como YYYY-MM-DD (sem o deslocamento de fuso do toISOString). */
export function hojeISO(base = new Date()): string {
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function somarDias(iso: string, dias: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + dias);
  return hojeISO(dt);
}

export function diaDaSemana(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

const NOMES_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const nomeDia = (n: number) => NOMES_DIA[n] ?? '';

export function formatarData(iso: string | null): string {
  if (!iso) return 'sem data';
  const hoje = hojeISO();
  if (iso === hoje) return 'hoje';
  if (iso === somarDias(hoje, 1)) return 'amanhã';
  if (iso === somarDias(hoje, -1)) return 'ontem';
  const [, m, d] = iso.split('-');
  return `${nomeDia(diaDaSemana(iso))} ${d}/${m}`;
}

/**
 * Próxima ocorrência de uma tarefa recorrente ao concluir.
 * Parte da data da tarefa (ou de hoje, se atrasada/sem data) e avança
 * até a primeira data futura que casa com a regra.
 */
export function proximaOcorrencia(t: Tarefa): string | null {
  if (t.recorrencia === 'nenhuma') return null;
  const hoje = hojeISO();
  let cursor = t.data && t.data > hoje ? t.data : hoje;
  if (t.recorrencia === 'diaria') return somarDias(cursor, 1);
  if (t.recorrencia === 'semanal') return somarDias(cursor, 7);
  // dias_semana
  const dias = t.recorrencia_dias?.length ? t.recorrencia_dias : [diaDaSemana(cursor)];
  for (let i = 1; i <= 7; i++) {
    const cand = somarDias(cursor, i);
    if (dias.includes(diaDaSemana(cand))) return cand;
  }
  return somarDias(cursor, 7);
}

export function rotuloRecorrencia(t: Tarefa): string | null {
  if (t.recorrencia === 'diaria') return 'todo dia';
  if (t.recorrencia === 'semanal') return 'toda semana';
  if (t.recorrencia === 'dias_semana') {
    const dias = (t.recorrencia_dias ?? []).slice().sort();
    return dias.length ? dias.map((d) => nomeDia(d).slice(0, 3)).join(' · ') : 'dias da semana';
  }
  return null;
}
