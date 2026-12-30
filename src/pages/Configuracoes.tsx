import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Copy, KeyRound, LogOut, PlugZap, Send } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ativarPush, desativarPush, enviarPushTeste, estadoPush, type EstadoPush } from '../lib/push';
import { gerarToken, listarTokens, revogarToken, type ApiToken } from '../lib/apiToken';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { sileo as toast } from '../components/ui/toast/toaster';

export default function Configuracoes() {
  const { user, signOut } = useAuth();
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [mexendo, setMexendo] = useState(false);
  const [tokens, setTokens] = useState<ApiToken[] | null>(null);
  const [tokenNovo, setTokenNovo] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);

  useEffect(() => { void estadoPush().then(setEstado); }, []);
  useEffect(() => {
    listarTokens().then(setTokens).catch(() => setTokens([]));
  }, []);

  const criarToken = async () => {
    setGerando(true);
    try {
      setTokenNovo(await gerarToken('Muse'));
      setTokens(await listarTokens());
    } catch {
      toast.warning('Não consegui gerar o token. O schema da API já foi aplicado no Supabase? (database/schema-api.sql)');
    } finally {
      setGerando(false);
    }
  };

  const revogar = async (id: string) => {
    try {
      await revogarToken(id);
      setTokens(await listarTokens());
      toast.success('Token revogado. O Muse não usa mais esse.');
    } catch {
      toast.warning('Não consegui revogar agora. Tenta de novo?');
    }
  };

  const copiarToken = async () => {
    if (!tokenNovo) return;
    try {
      await navigator.clipboard.writeText(tokenNovo);
      toast.success('Token copiado 📋 Cola lá no Muse e guarda com carinho.');
    } catch {
      toast.warning('Não consegui copiar — seleciona o token e copia na mão.');
    }
  };

  const ativar = async () => {
    setMexendo(true);
    try {
      await ativarPush();
      setEstado('ativado');
      toast.success('Notificações ativadas 🔔');
    } catch (e) {
      toast.warning(e instanceof Error ? e.message : 'Não deu pra ativar agora.');
      void estadoPush().then(setEstado);
    } finally {
      setMexendo(false);
    }
  };

  const testar = async () => {
    setMexendo(true);
    try {
      const enviados = await enviarPushTeste();
      toast.success(
        enviados === 1
          ? 'Teste enviado 🔔 Deve apitar aí em segundos.'
          : `Teste enviado pra ${enviados} aparelhos 🔔`,
      );
    } catch (e) {
      toast.warning(e instanceof Error ? e.message : 'Não deu pra enviar o teste agora.');
    } finally {
      setMexendo(false);
    }
  };

  const desativar = async () => {
    setMexendo(true);
    try {
      await desativarPush();
      setEstado('desativado');
      toast.success('Notificações desativadas neste aparelho.');
    } finally {
      setMexendo(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-2xl gap-7 lg:max-w-5xl lg:grid-cols-2 lg:items-start">
      <h1 className="font-serif text-[30px] lg:col-span-2 lg:text-4xl font-medium leading-tight tracking-tight">Configurações</h1>

      <Card>
        <CardHeader><CardTitle className="text-base">Conta</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{user?.email}</p>
          <Button variant="outline" className="min-h-11" onClick={signOut}>
            <LogOut className="mr-2 h-4 w-4" /> Sair
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Notificações (push)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Com o push ativado neste aparelho, eu aviso na hora da tarefa, mando o
            resumo da manhã e te conto quando te cutucarem ou reagirem — mesmo com
            o app fechado. Cada aparelho ativa o seu.
          </p>
          {estado === null && <p className="text-sm text-muted-foreground">Checando…</p>}
          {estado === 'ativado' && (
            <>
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <BellRing className="h-4 w-4 text-emerald-500" /> Ativado neste aparelho 🔔
              </p>
              <div className="flex flex-wrap gap-2">
                <Button className="min-h-11" disabled={mexendo} onClick={testar}>
                  <Send className="mr-2 h-4 w-4" /> Enviar notificação de teste
                </Button>
                <Button variant="outline" className="min-h-11" disabled={mexendo} onClick={desativar}>
                  <BellOff className="mr-2 h-4 w-4" /> Desativar neste aparelho
                </Button>
              </div>
            </>
          )}
          {estado === 'desativado' && (
            <Button className="min-h-11" disabled={mexendo} onClick={ativar}>
              <Bell className="mr-2 h-4 w-4" /> Ativar notificações
            </Button>
          )}
          {estado === 'negado' && (
            <p className="text-sm text-muted-foreground">
              A permissão foi negada no navegador. Pra liberar: configurações do
              navegador/site → Notificações → Permitir, depois volta aqui.
            </p>
          )}
          {estado === 'indisponivel' && (
            <p className="text-sm text-muted-foreground">
              Este navegador não suporta push. No iPhone, instala o app na tela de
              início primeiro (Compartilhar → Adicionar à Tela de Início) e ativa por lá.
            </p>
          )}
          {estado === 'sem-chave' && (
            <p className="text-sm text-muted-foreground">
              Push ainda não configurado no servidor (falta a chave VAPID — ver README).
              Enquanto isso, com o app aberto eu aviso na hora marcada.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader><CardTitle className="text-base">API pro Muse</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Token pessoal pra conectar o Muse (igual ao MyDinDin): com ele, o
            assistente vê e cria tarefas suas e dos seus grupos, conclui, adia
            e cutuca — mas <strong>não exclui nada</strong>. O token aparece{' '}
            <strong>uma única vez</strong>; no banco fica só o hash dele.
          </p>

          {tokenNovo && (
            <div className="space-y-2 rounded-2xl border border-amber-400/50 bg-amber-400/10 p-4">
              <p className="text-sm font-medium">Seu token novo — copia agora, ele não aparece de novo:</p>
              <code className="block break-all rounded-lg bg-background/70 px-3 py-2 text-xs">{tokenNovo}</code>
              <div className="flex flex-wrap gap-2">
                <Button className="min-h-11" onClick={copiarToken}>
                  <Copy className="mr-2 h-4 w-4" /> Copiar token
                </Button>
                <Button variant="outline" className="min-h-11" onClick={() => setTokenNovo(null)}>
                  Já guardei
                </Button>
              </div>
            </div>
          )}

          <Button className="min-h-11" disabled={gerando} onClick={criarToken}>
            <KeyRound className="mr-2 h-4 w-4" /> Gerar token pro Muse
          </Button>

          {tokens === null && <p className="text-sm text-muted-foreground">Checando tokens…</p>}
          {tokens !== null && tokens.length === 0 && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <PlugZap className="h-4 w-4" /> Nenhum token ainda.
            </p>
          )}
          {tokens?.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/50 pt-3 text-sm">
              <span className="font-medium">{t.nome}</span>
              <span className="text-muted-foreground">
                criado em {new Date(t.criado_em).toLocaleDateString('pt-BR')}
                {t.ultimo_uso
                  ? ` · último uso ${new Date(t.ultimo_uso).toLocaleString('pt-BR')}`
                  : ' · nunca usado'}
              </span>
              {t.revogado_em ? (
                <span className="text-destructive">revogado</span>
              ) : (
                <Button variant="outline" className="ml-auto min-h-11" onClick={() => revogar(t.id)}>
                  Revogar
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
