// Modelo único do app de rotina (refactor-rotina).
// Uma tarefa é tudo que existe: sem paciente, sem médico, sem categoria obrigatória.

export type Recorrencia = 'nenhuma' | 'diaria' | 'dias_semana' | 'semanal';

export interface Tarefa {
  id: string;
  titulo: string;
  /** Data (YYYY-MM-DD) ou null = caixa de entrada / sem data. */
  data: string | null;
  /** Hora (HH:MM:SS) opcional. */
  hora: string | null;
  recorrencia: Recorrencia;
  /** Dias da semana (0=domingo … 6=sábado) quando recorrencia = 'dias_semana'. */
  recorrencia_dias: number[] | null;
  /** Top 3 do dia (máx. 3 pendentes, garantido na UI). */
  prioridade: boolean;
  /** Eisenhower (opcional). */
  urgente: boolean;
  importante: boolean;
  /** true = tarefa "nossa" (visível pros dois); false = só do dono. */
  compartilhada: boolean;
  dono_id: string;
  feito_em: string | null;
  created_at: string;
  updated_at: string;
}

export interface NovaTarefa {
  titulo: string;
  data?: string | null;
  hora?: string | null;
  recorrencia?: Recorrencia;
  recorrencia_dias?: number[] | null;
  prioridade?: boolean;
  urgente?: boolean;
  importante?: boolean;
  compartilhada?: boolean;
}
