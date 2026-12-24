import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Users } from 'lucide-react';
import { useCriarTarefa } from '../hooks/useTarefas';
import { useGrupos } from '../hooks/useGrupos';
import { hojeISO, nomeDia, somarDias } from '../lib/datas';
import { interpretarCaptura } from '../lib/capturaNatural.ts';
import { cn } from '../lib/utils';
import { Button } from '../components/ui/Button';
import { sileo as toast } from '../components/ui/toast/toaster';
import type { Recorrencia } from '../types';

type Quando = 'hoje' | 'amanha' | 'semana' | 'sem-data';

const CHIPS_QUANDO: { id: Quando; rotulo: string }[] = [
  { id: 'hoje', rotulo: 'Hoje' },
  { id: 'amanha', rotulo: 'Amanhã' },
  { id: 'semana', rotulo: 'Em 1 semana' },
  { id: 'sem-data', rotulo: 'Sem data' },
];

const CHIPS_RECORRENCIA: { id: Recorrencia; rotulo: string }[] = [
  { id: 'nenhuma', rotulo: 'Uma vez' },
  { id: 'diaria', rotulo: 'Todo dia' },
  { id: 'dias_semana', rotulo: 'Dias da semana' },
  { id: 'semanal', rotulo: 'Toda semana' },
];

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'press flex min-h-11 items-center rounded-full px-3 text-xs font-medium transition-colors',
        ativo ? 'bg-marca text-white' : 'bg-secondary text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

export default function Capturar() {
  const [titulo, setTitulo] = useState('');
  const [quando, setQuando] = useState<Quando>('hoje');
  const [hora, setHora] = useState('');
  const [recorrencia, setRecorrencia] = useState<Recorrencia>('nenhuma');
  const [dias, setDias] = useState<number[]>([]);
  const [grupoId, setGrupoId] = useState<string | null>(null);
  const [dataEspecifica, setDataEspecifica] = useState<string | null>(null);
  const { data: grupos } = useGrupos();
  const [urgente, setUrgente] = useState(false);
  const [importante, setImportante] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const criar = useCriarTarefa();

  const entendido = useMemo(
    () => (titulo.trim() ? interpretarCaptura(titulo) : null),
    [titulo],
  );

  /** Aplica o que o parser entendeu nos chips (continua editável). */
  const aplicarEntendido = () => {
    if (!entendido?.resumo) return;
    setTitulo(entendido.titulo);
    if (entendido.data) {
      if (entendido.data === hojeISO()) { setQuando('hoje'); setDataEspecifica(null); }
      else if (entendido.data === somarDias(hojeISO(), 1)) { setQuando('amanha'); setDataEspecifica(null); }
      else { setDataEspecifica(entendido.data); }
    }
    if (entendido.hora) setHora(entendido.hora);
    setRecorrencia(entendido.recorrencia);
    if (entendido.recorrencia_dias) setDias(entendido.recorrencia_dias);
  };

  const dataDe = (): string | null => {
    if (dataEspecifica) return dataEspecifica;
    if (quando === 'hoje') return hojeISO();
    if (quando === 'amanha') return somarDias(hojeISO(), 1);
    if (quando === 'semana') return somarDias(hojeISO(), 7);
    return null;
  };

  const salvar = () => {
    const t = titulo.trim();
    if (!t) return;
    if (recorrencia === 'dias_semana' && dias.length === 0) {
      toast.warning('Escolhe pelo menos um dia da semana 🙂');
      return;
    }
    criar.mutate(
      {
        titulo: t,
        data: dataDe(),
        hora: hora || null,
        recorrencia,
        recorrencia_dias: recorrencia === 'dias_semana' ? dias : null,
        grupo_id: grupoId,
        urgente,
        importante,
      },
      {
        onSuccess: () => toast.success('Anotado ✓ Pode capturar a próxima.'),
        onError: () => toast.error('Não consegui salvar. Tenta de novo?'),
      },
    );
    setTitulo('');
    inputRef.current?.focus();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-7 lg:max-w-3xl lg:rounded-3xl lg:border lg:border-border/50 lg:bg-card/35 lg:p-10 lg:backdrop-blur-xl">
      <div>
        <h1 className="font-serif text-[30px] lg:text-4xl font-medium leading-tight tracking-tight">Capturar</h1>
        <p className="text-sm text-muted-foreground">Tira da cabeça, põe aqui. Sem categoria, sem formulário.</p>
      </div>

      <input
        ref={inputRef}
        autoFocus
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && salvar()}
        placeholder="O que precisa ser feito? Ex.: pagar conta sexta"
        className="w-full rounded-2xl border border-border/60 bg-card/45 backdrop-blur-xl px-4 py-4 text-base outline-none placeholder:text-muted-foreground shadow-sm focus:ring-2 focus:ring-ring"
      />

      {entendido?.resumo && (
        <button
          type="button"
          onClick={aplicarEntendido}
          className="flex min-h-11 w-full items-center gap-1.5 rounded-2xl bg-amber-400/10 px-4 text-left text-sm text-muted-foreground"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
          <span>
            Entendi: <strong className="text-foreground">{entendido.titulo}</strong> · {entendido.resumo}
            {' '}— toca pra aplicar (dá pra ajustar nos chips depois)
          </span>
        </button>
      )}
      {dataEspecifica && (
        <p className="text-xs text-muted-foreground">
          Data escolhida: <strong className="text-foreground">{dataEspecifica.split('-').reverse().join('/')}</strong>
          {' '}(toca num chip de “Quando” pra trocar)
        </p>
      )}

      <div className="grid gap-7 md:grid-cols-2">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Quando</p>
        <div className="flex flex-wrap items-center gap-2">
          {CHIPS_QUANDO.map((c) => (
            <Chip key={c.id} ativo={!dataEspecifica && quando === c.id} onClick={() => { setQuando(c.id); setDataEspecifica(null); }}>{c.rotulo}</Chip>
          ))}
          <input
            type="time"
            value={hora}
            onChange={(e) => setHora(e.target.value)}
            className="min-h-11 rounded-full bg-secondary px-3 text-base text-foreground outline-none"
            aria-label="Hora (opcional)"
          />
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Repete?</p>
        <div className="flex flex-wrap gap-2">
          {CHIPS_RECORRENCIA.map((c) => (
            <Chip key={c.id} ativo={recorrencia === c.id} onClick={() => setRecorrencia(c.id)}>{c.rotulo}</Chip>
          ))}
        </div>
        {recorrencia === 'dias_semana' && (
          <div className="flex flex-wrap gap-2 pt-1">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <Chip
                key={d}
                ativo={dias.includes(d)}
                onClick={() => setDias((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))}
              >
                {nomeDia(d).slice(0, 3)}
              </Chip>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pra quem?</p>
        <div className="flex flex-wrap gap-2">
          <Chip ativo={grupoId === null} onClick={() => setGrupoId(null)}>Só minha</Chip>
          {(grupos ?? []).map((g) => (
            <Chip key={g.id} ativo={grupoId === g.id} onClick={() => setGrupoId(g.id)}>
              <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" /> {g.nome}</span>
            </Chip>
          ))}
        </div>
        {(grupos ?? []).length === 0 && (
          <p className="text-xs text-muted-foreground">
            Pra dividir tarefas, cria um grupo na aba <Link to="/grupos" className="underline">Grupos</Link> e manda o código de convite.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Detalhes (opcional)</p>
        <div className="flex flex-wrap gap-2">
          <Chip ativo={urgente} onClick={() => setUrgente(!urgente)}>Urgente</Chip>
          <Chip ativo={importante} onClick={() => setImportante(!importante)}>Importante</Chip>
        </div>
      </div>

      </div>

      <Button onClick={salvar} disabled={!titulo.trim() || criar.isPending} className="w-full lg:w-auto lg:px-10" size="lg">
        Anotar
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Enter também salva. Depois é só olhar a tela <Link to="/hoje" className="underline">Hoje</Link>.
      </p>
    </div>
  );
}
