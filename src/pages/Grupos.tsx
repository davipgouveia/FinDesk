import { useState } from 'react';
import { Copy, Crown, LogOut, RefreshCw, Trash2, UserMinus, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  useCriarGrupo,
  useEntrarGrupo,
  useExcluirGrupo,
  useGrupos,
  useRegenerarCodigo,
  useRemoverMembro,
} from '../hooks/useGrupos';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { MuralGrupo } from '../components/Fase2Cards';
import { SkeletonTarefas } from '../components/ui/Skeleton';
import { sileo as toast } from '../components/ui/toast/toaster';
import type { GrupoCompleto } from '../types';

const inputCls =
  'w-full rounded-2xl border border-border/60 bg-card/45 backdrop-blur-xl px-4 py-3 text-sm outline-none placeholder:text-muted-foreground shadow-sm focus:ring-2 focus:ring-ring';

type Confirmacao =
  | { tipo: 'sair'; grupo: GrupoCompleto }
  | { tipo: 'excluir'; grupo: GrupoCompleto }
  | { tipo: 'remover'; grupo: GrupoCompleto; usuarioId: string; nome: string }
  | null;

export default function Grupos() {
  const { user } = useAuth();
  const { data: grupos, isLoading, isError } = useGrupos();
  const criar = useCriarGrupo();
  const entrar = useEntrarGrupo();
  const regenerar = useRegenerarCodigo();
  const remover = useRemoverMembro();
  const excluir = useExcluirGrupo();

  const nomePadrao = (user?.email ?? '').split('@')[0] || 'Eu';
  const [meuNome, setMeuNome] = useState('');
  const [nomeGrupo, setNomeGrupo] = useState('');
  const [codigo, setCodigo] = useState('');
  const [confirmacao, setConfirmacao] = useState<Confirmacao>(null);

  const nomeExibicao = meuNome.trim() || nomePadrao;

  const criarGrupo = () => {
    if (!nomeGrupo.trim()) return;
    criar.mutate(
      { nome: nomeGrupo.trim(), nomeExibicao },
      {
        onSuccess: () => {
          toast.success('Grupo criado ✓ Compartilha o código pra convidar.');
          setNomeGrupo('');
        },
        onError: () => toast.error('Não consegui criar o grupo. Tenta de novo?'),
      },
    );
  };

  const entrarGrupo = () => {
    if (!codigo.trim()) return;
    entrar.mutate(
      { codigo: codigo.trim(), nomeExibicao },
      {
        onSuccess: () => {
          toast.success('Você entrou no grupo ✓');
          setCodigo('');
        },
        onError: (e) =>
          toast.error(e instanceof Error ? e.message : 'Não consegui entrar. Confere o código.'),
      },
    );
  };

  const copiarCodigo = async (grupo: GrupoCompleto) => {
    try {
      await navigator.clipboard.writeText(grupo.codigo_convite);
      toast.success(`Código ${grupo.codigo_convite} copiado ✓`);
    } catch {
      toast.warning(`Código do grupo: ${grupo.codigo_convite}`);
    }
  };

  const confirmar = () => {
    if (!confirmacao) return;
    const fechar = () => setConfirmacao(null);
    if (confirmacao.tipo === 'sair' && user) {
      remover.mutate(
        { grupoId: confirmacao.grupo.id, usuarioId: user.id },
        { onSuccess: () => toast.success('Você saiu do grupo.'), onSettled: fechar },
      );
    } else if (confirmacao.tipo === 'remover') {
      remover.mutate(
        { grupoId: confirmacao.grupo.id, usuarioId: confirmacao.usuarioId },
        { onSuccess: () => toast.success(`${confirmacao.nome} saiu do grupo.`), onSettled: fechar },
      );
    } else if (confirmacao.tipo === 'excluir') {
      excluir.mutate(confirmacao.grupo.id, {
        onSuccess: () => toast.success('Grupo excluído.'),
        onSettled: fechar,
      });
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-7 lg:max-w-none">
      <div>
        <h1 className="font-serif text-[30px] lg:text-4xl font-medium leading-tight tracking-tight">Grupos</h1>
        <p className="text-sm text-muted-foreground">
          Tarefa pessoal é só tua. Tarefa de grupo, só quem tá no grupo vê — igual ao MyDinDin.
        </p>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
      <Card className="md:col-span-2 xl:col-span-1">
        <CardHeader><CardTitle className="text-base">Seu nome nos grupos</CardTitle></CardHeader>
        <CardContent>
          <input
            value={meuNome}
            onChange={(e) => setMeuNome(e.target.value)}
            placeholder={nomePadrao}
            className={inputCls}
            aria-label="Seu nome de exibição nos grupos"
          />
          <p className="mt-2 text-xs text-muted-foreground">
            É assim que te veem ao criar ou entrar num grupo.
          </p>
        </CardContent>
      </Card>

      <div className="contents">
        <Card>
          <CardHeader><CardTitle className="text-base">Criar grupo</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <input
              value={nomeGrupo}
              onChange={(e) => setNomeGrupo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && criarGrupo()}
              placeholder="Ex.: Davi & Laryssa"
              className={inputCls}
              aria-label="Nome do grupo"
            />
            <Button onClick={criarGrupo} disabled={!nomeGrupo.trim() || criar.isPending} className="w-full">
              Criar e gerar convite
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Entrar com código</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <input
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && entrarGrupo()}
              placeholder="Ex.: AB3K9XYZ"
              className={`${inputCls} uppercase tracking-widest`}
              aria-label="Código de convite"
              autoCapitalize="characters"
            />
            <Button
              variant="secondary"
              onClick={entrarGrupo}
              disabled={!codigo.trim() || entrar.isPending}
              className="w-full"
            >
              Entrar no grupo
            </Button>
          </CardContent>
        </Card>
      </div>
      </div>

      {isLoading && <SkeletonTarefas linhas={2} />}
      {isError && (
        <p className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
          Não consegui carregar os grupos. Se o schema de grupos ainda não foi aplicado no
          Supabase, é isso — ver README.
        </p>
      )}
      {!isLoading && !isError && (grupos ?? []).length === 0 && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Users className="h-4 w-4" /> Nenhum grupo ainda. Cria um e manda o código pra quem
          vai dividir a rotina contigo 💛
        </p>
      )}

      <div className="grid items-start gap-4 md:grid-cols-2">
      {(grupos ?? []).map((grupo, i) => (
        <Card key={grupo.id} className="anim-item card-hover" style={{ '--i': Math.min(i, 8) } as React.CSSProperties}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              {grupo.nome}
              {grupo.meu_papel === 'dono' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] font-medium text-amber-500">
                  <Crown className="h-3 w-3" /> dono
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <MuralGrupo grupo={grupo} />
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Convite:</span>
              <code className="rounded-lg bg-secondary px-2 py-1 text-sm font-semibold tracking-widest">
                {grupo.codigo_convite}
              </code>
              <Button variant="ghost" size="sm" onClick={() => copiarCodigo(grupo)}>
                <Copy className="mr-1 h-3.5 w-3.5" /> Copiar
              </Button>
              {grupo.meu_papel === 'dono' && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={regenerar.isPending}
                  onClick={() =>
                    regenerar.mutate(grupo.id, {
                      onSuccess: () => toast.success('Código novo gerado. O antigo parou de valer.'),
                      onError: () => toast.error('Não consegui trocar o código.'),
                    })
                  }
                >
                  <RefreshCw className="mr-1 h-3.5 w-3.5" /> Trocar código
                </Button>
              )}
            </div>

            <ul className="space-y-1.5">
              {grupo.membros.map((m) => (
                <li key={m.usuario_id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {m.nome_exibicao}
                    {m.usuario_id === user?.id && (
                      <span className="text-muted-foreground"> (você)</span>
                    )}
                  </span>
                  {m.papel === 'dono' && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                  {grupo.meu_papel === 'dono' && m.usuario_id !== user?.id && (
                    <button
                      type="button"
                      aria-label={`Remover ${m.nome_exibicao} do grupo`}
                      title="Remover do grupo"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() =>
                        setConfirmacao({
                          tipo: 'remover',
                          grupo,
                          usuarioId: m.usuario_id,
                          nome: m.nome_exibicao,
                        })
                      }
                    >
                      <UserMinus className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-2 pt-1">
              {grupo.meu_papel === 'dono' ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive"
                  onClick={() => setConfirmacao({ tipo: 'excluir', grupo })}
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5" /> Excluir grupo
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmacao({ tipo: 'sair', grupo })}
                >
                  <LogOut className="mr-1 h-3.5 w-3.5" /> Sair do grupo
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
      </div>

      <ConfirmModal
        isOpen={!!confirmacao}
        onClose={() => setConfirmacao(null)}
        onConfirm={confirmar}
        type="danger"
        confirmText={
          confirmacao?.tipo === 'excluir'
            ? 'Excluir grupo'
            : confirmacao?.tipo === 'remover'
              ? 'Remover'
              : 'Sair do grupo'
        }
        title={
          confirmacao?.tipo === 'excluir'
            ? `Excluir "${confirmacao.grupo.nome}"?`
            : confirmacao?.tipo === 'remover'
              ? `Remover ${confirmacao.nome}?`
              : `Sair de "${confirmacao?.grupo.nome}"?`
        }
        description={
          confirmacao?.tipo === 'excluir'
            ? 'Isso apaga o grupo e todas as tarefas dele, pra todo mundo. Não tem volta.'
            : confirmacao?.tipo === 'remover'
              ? 'A pessoa perde o acesso às tarefas do grupo na hora.'
              : 'Você deixa de ver as tarefas desse grupo. Dá pra voltar com o código de convite.'
        }
      />
    </div>
  );
}
