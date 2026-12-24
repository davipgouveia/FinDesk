import { diaDaSemana, hojeISO, nomeDia, somarDias } from './datas.ts';
import type { Recorrencia } from '../types/index.ts';

/**
 * Captura natural em PT-BR, sem IA: entende data/hora/recorrência
 * simples no meio do texto e devolve o título limpo.
 *
 * Exemplos:
 *  - "academia amanhã 7h"        → amanhã, 07:00
 *  - "pagar conta sexta"         → próxima sexta
 *  - "remédio todo dia 8h"       → diária, 08:00, começa hoje
 *  - "reunião segunda 14h30"     → próxima segunda, 14:30
 *  - "regar plantas seg qua sex"→ dias_semana [1,3,5]
 *  - "dentista 25/12 10h"        → 25/12 (ano corrente ou próximo)
 *  - "comprar leite"             → nada entendido (data null)
 *
 * A UI mostra o que foi entendido antes de salvar e deixa editar
 * pelos chips — o parser nunca salva sozinho sem a pessoa ver.
 */
export interface CapturaEntendida {
  titulo: string;
  data: string | null;
  hora: string | null; // HH:MM
  recorrencia: Recorrencia;
  recorrencia_dias: number[] | null;
  /** Resumo legível do que foi entendido (pra mostrar na UI). */
  resumo: string | null;
}

const semAcento = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const DIAS: Record<string, number> = {
  domingo: 0, dom: 0,
  segunda: 1, seg: 1,
  terca: 2, ter: 2,
  quarta: 3, qua: 3,
  quinta: 4, qui: 4,
  sexta: 5, sex: 5,
  sabado: 6, sab: 6,
};

/** Próxima data (hoje inclusive se `incluirHoje`) com esse dia da semana. */
function proximoDiaSemana(dia: number, incluirHoje: boolean, baseISO: string): string {
  const atual = diaDaSemana(baseISO);
  let diff = (dia - atual + 7) % 7;
  if (diff === 0 && !incluirHoje) diff = 7;
  return somarDias(baseISO, diff);
}

export function interpretarCaptura(textoOriginal: string, base = new Date()): CapturaEntendida {
  const hoje = hojeISO(base);
  let texto = ` ${textoOriginal.trim()} `;
  let data: string | null = null;
  let hora: string | null = null;
  let recorrencia: Recorrencia = 'nenhuma';
  let dias: number[] | null = null;
  const partesResumo: string[] = [];

  const tirar = (regex: RegExp): RegExpMatchArray | null => {
    const m = texto.match(regex);
    if (m) texto = texto.replace(regex, ' ');
    return m;
  };
  // Versão sem acento pra casar, mas removendo do texto original:
  // os regex abaixo aceitam as variantes com/sem acento direto.

  // ---- recorrência ----
  if (tirar(/\btodo dia\b|\btodos os dias\b|\bdiariamente\b/i)) {
    recorrencia = 'diaria';
    data = hoje;
    partesResumo.push('todo dia');
  } else if (tirar(/\btoda semana\b|\bsemanalmente\b/i)) {
    recorrencia = 'semanal';
    partesResumo.push('toda semana');
  } else {
    const toda = texto.match(/\btod[ao]s?\s+(domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)s?\b/i);
    if (toda) {
      const dia = DIAS[semAcento(toda[1])];
      tirar(/\btod[ao]s?\s+(domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)s?\b/i);
      recorrencia = 'dias_semana';
      dias = [dia];
      data = proximoDiaSemana(dia, true, hoje);
      partesResumo.push(`toda ${nomeDia(dia)}`);
    }
  }

  // ---- lista de dias: "seg qua sex" / "segunda, quarta e sexta" ----
  if (recorrencia === 'nenhuma') {
    const padraoDia = '(?:domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|dom|seg|ter|qua|qui|sex|s[áa]b)';
    const lista = new RegExp(`\\b${padraoDia}(?:\\s*(?:,|e)\\s*${padraoDia}|\\s+${padraoDia})+\\b`, 'i');
    const m = texto.match(lista);
    if (m) {
      const achados = [...new Set(
        (semAcento(m[0]).match(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado|dom|seg|ter|qua|qui|sex|sab)\b/g) ?? [])
          .map((d) => DIAS[d]),
      )].sort();
      if (achados.length >= 2) {
        tirar(lista);
        recorrencia = 'dias_semana';
        dias = achados;
        // Começa no próximo dia da lista (hoje inclusive).
        data = achados.map((d) => proximoDiaSemana(d, true, hoje)).sort()[0];
        partesResumo.push(achados.map((d) => nomeDia(d).slice(0, 3)).join(' · '));
      }
    }
  }

  // ---- data explícita dd/mm(/aaaa) ----
  const explicita = tirar(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (explicita) {
    const d = Number(explicita[1]);
    const mes = Number(explicita[2]);
    let ano = explicita[3] ? Number(explicita[3]) : base.getFullYear();
    if (ano < 100) ano += 2000;
    if (d >= 1 && d <= 31 && mes >= 1 && mes <= 12) {
      let iso = `${ano}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (!explicita[3] && iso < hoje) iso = `${ano + 1}${iso.slice(4)}`;
      data = iso;
      partesResumo.push(`${String(d).padStart(2, '0')}/${String(mes).padStart(2, '0')}`);
    }
  }

  // ---- relativos ----
  if (!data || recorrencia === 'semanal') {
    if (tirar(/\bdepois de amanh[ãa](?![a-zà-ÿ])/i)) {
      data = somarDias(hoje, 2);
      partesResumo.push('depois de amanhã');
    } else if (tirar(/\bamanh[ãa](?![a-zà-ÿ])/i)) {
      data = somarDias(hoje, 1);
      partesResumo.push('amanhã');
    } else if (tirar(/\bhoje\b/i)) {
      data = hoje;
      partesResumo.push('hoje');
    } else if (tirar(/\bsemana que vem\b|\bpr[óo]xima semana\b/i)) {
      data = somarDias(hoje, 7);
      partesResumo.push('semana que vem');
    }
  }

  // ---- dia da semana solto: "sexta", "na segunda" ----
  if (!data) {
    const m = texto.match(/\b(?:na|no|em)?\s*(domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)(?:-feira)?\b/i);
    if (m) {
      const dia = DIAS[semAcento(m[1])];
      tirar(/\b(?:na|no|em)?\s*(domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)(?:-feira)?\b/i);
      // Dia solto = próxima ocorrência (se for hoje, vale hoje).
      data = proximoDiaSemana(dia, true, hoje);
      if (recorrencia === 'semanal') {
        recorrencia = 'dias_semana';
        dias = [dia];
      }
      partesResumo.push(nomeDia(dia));
    }
  }
  if (recorrencia === 'semanal' && !data) data = somarDias(hoje, 7);

  // ---- hora: 7h, 7h30, 14:30, às 8, 8 da manhã/noite ----
  const horaMatch =
    texto.match(/(?:(?<![a-zà-ÿ0-9])[àa]s\s*)?(\d{1,2})h(\d{2})?\b/i) ||
    texto.match(/(?:(?<![a-zà-ÿ0-9])[àa]s\s*)?(\d{1,2}):(\d{2})\b/) ||
    texto.match(/(?<![a-zà-ÿ0-9])[àa]s\s*(\d{1,2})(?:\s*(da\s*(?:manh[ãa]|tarde|noite)))?(?![a-zà-ÿ0-9])/i) ||
    texto.match(/\b(\d{1,2})\s*da\s*(manh[ãa]|tarde|noite)(?![a-zà-ÿ])/i);
  if (horaMatch) {
    let h = Number(horaMatch[1]);
    const min = horaMatch[2] && /^\d{2}$/.test(horaMatch[2]) ? Number(horaMatch[2]) : 0;
    const periodo = semAcento(horaMatch[0]);
    if ((periodo.includes('tarde') || periodo.includes('noite')) && h < 12) h += 12;
    if (h >= 0 && h <= 23 && min <= 59) {
      hora = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      texto = texto.replace(horaMatch[0], ' ');
      partesResumo.push(hora);
    }
  }

  const titulo = texto.replace(/\s+/g, ' ').replace(/^[\s,;-]+|[\s,;-]+$/g, '').trim();
  return {
    titulo: titulo || textoOriginal.trim(),
    data,
    hora,
    recorrencia,
    recorrencia_dias: dias,
    resumo: partesResumo.length ? partesResumo.join(' · ') : null,
  };
}
