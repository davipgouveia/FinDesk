import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ativarPush, desativarPush, estadoPush, type EstadoPush } from '../lib/push';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { sileo as toast } from '../components/ui/toast/toaster';

export default function Configuracoes() {
  const { user, signOut } = useAuth();
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [mexendo, setMexendo] = useState(false);

  useEffect(() => { void estadoPush().then(setEstado); }, []);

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
    <div className="mx-auto max-w-2xl space-y-7">
      <h1 className="font-serif text-[30px] font-medium leading-tight tracking-tight">Configurações</h1>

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
              <Button variant="outline" className="min-h-11" disabled={mexendo} onClick={desativar}>
                <BellOff className="mr-2 h-4 w-4" /> Desativar neste aparelho
              </Button>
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
    </div>
  );
}
