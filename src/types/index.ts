// Modelo do app de rotina (refactor-rotina), com grupos estilo MyDinDin.
// Tarefa pessoal: grupo_id null (só o dono vê). Tarefa de grupo: só membros.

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
  /** null = pessoal (só o dono); preenchido = tarefa do grupo (só membros). */
  grupo_id: string | null;
  dono_id: string;
  feito_em: string | null;
  /** Quantas vezes foi adiada (vergonha produtiva, com carinho). */
  adiamentos: number;
  /** Foto OPCIONAL no Storage (bucket fotos-tarefas) ou null. */
  foto_path: string | null;
  /** Quem concluiu (pode ser outro membro do grupo). */
  concluida_por: string | null;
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
  grupo_id?: string | null;
}

export type PapelGrupo = 'dono' | 'membro';

export interface Grupo {
  id: string;
  nome: string;
  criado_por: string;
  codigo_convite: string;
  /** Muralzinho: recado fixo do grupo (editável por membros). */
  recado: string | null;
  recado_por: string | null;
  recado_em: string | null;
  created_at: string;
  updated_at: string;
}

export interface GrupoMembro {
  grupo_id: string;
  usuario_id: string;
  papel: PapelGrupo;
  nome_exibicao: string;
  entrou_em: string;
}

/** Grupo já com os membros e o meu papel nele (pra UI). */
export interface GrupoCompleto extends Grupo {
  membros: GrupoMembro[];
  meu_papel: PapelGrupo;
}

export interface Cutucada {
  id: string;
  tarefa_id: string;
  grupo_id: string;
  de_id: string;
  para_id: string;
  lida_em: string | null;
  created_at: string;
}

export interface Reacao {
  id: string;
  tarefa_id: string;
  usuario_id: string;
  emoji: string;
  created_at: string;
}

export interface ModeloItem {
  id: string;
  modelo_id: string;
  titulo: string;
  hora: string | null;
  recorrencia: Recorrencia;
  recorrencia_dias: number[] | null;
  urgente: boolean;
  importante: boolean;
  ordem: number;
}

export interface Modelo {
  id: string;
  nome: string;
  dono_id: string;
  grupo_id: string | null;
  created_at: string;
  updated_at: string;
  itens: ModeloItem[];
}
