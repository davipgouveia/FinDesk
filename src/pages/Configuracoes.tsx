import { useEffect, useState } from 'react';
import { Bell, BellRing, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { sileo as toast } from '../components/ui/toast/toaster';

export default function Configuracoes() {
  const { user, signOut } = useAuth();
  const [permissao, setPermissao] = useState<NotificationPermission | 'unsupported'>(
    'Notification' in window ? Notification.permission : 'unsupported',
  );

  useEffect(() => {
    if ('Notification' in window) setPermissao(Notification.permission);
  }, []);

  const ativarNotificacoes = async () => {
    if (!('Notification' in window)) return;
    const resultado = await Notification.requestPermission();
    setPermissao(resultado);
    if (resultado === 'granted') {
      new Notification('Lembretes ativados 💛', { body: 'Vou te avisar na hora das tarefas com horário.' });
    } else {
      toast.warning('Sem permissão, não consigo avisar. Dá pra liberar nas configurações do navegador.');
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">Configurações</h1>

      <Card>
        <CardHeader><CardTitle className="text-base">Conta</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{user?.email}</p>
          <Button variant="outline" onClick={signOut}>
            <LogOut className="mr-2 h-4 w-4" /> Sair
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Lembretes</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {permissao === 'granted' ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <BellRing className="h-4 w-4 text-emerald-500" />
              Ativados: aviso na hora marcada, com o app aberto ou instalado.
            </p>
          ) : permissao === 'unsupported' ? (
            <p className="text-sm text-muted-foreground">Este navegador não suporta notificações.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Ativa pra ser avisado(a) na hora das tarefas com horário.
              </p>
              <Button onClick={ativarNotificacoes}>
                <Bell className="mr-2 h-4 w-4" /> Ativar lembretes
              </Button>
            </>
          )}
          <p className="text-xs text-muted-foreground">
            Push com o app fechado (resumo da manhã + lembrete na hora) é a próxima fase — ver README.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
