import { hojeISO, somarDias } from './datas';
import type { Tarefa } from '../types';

/**
 * Streak gentil: dias seguidos com pelo menos 1 tarefa concluída
 * (pessoal ou de grupo — tudo que a pessoa vê). Hoje ainda sem
 * concluir não quebra a sequência (conta até ontem); o recorde
 * fica de lembrança boa, sem punição.
 */
export function calcularStreak(tarefas: Tarefa[], base = new Date()) {
  const diasComFeito = new Set<string>();
  for (const t of tarefas) {
    if (!t.feito_em) continue;
    diasComFeito.add(hojeISO(new Date(t.feito_em)));
  }
  const hoje = hojeISO(base);
  let atual = 0;
  let cursor = diasComFeito.has(hoje) ? hoje : somarDias(hoje, -1);
  while (diasComFeito.has(cursor)) {
    atual++;
    cursor = somarDias(cursor, -1);
  }
  let recorde = 0;
  let corrida = 0;
  for (const dia of [...diasComFeito].sort()) {
    corrida = diasComFeito.has(somarDias(dia, -1)) ? corrida + 1 : 1;
    recorde = Math.max(recorde, corrida);
  }
  return { atual, recorde: Math.max(recorde, atual), fezHoje: diasComFeito.has(hoje) };
}
