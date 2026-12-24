import { useEffect, useState } from 'react';
import { Download, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import { Logo } from './Logo';
import { aoMudarFila, pendentesOffline } from '../lib/filaOffline';

const CHAVE_DISPENSA = 'hoje-vai-instalar-dispensado-em';
const DIAS_PRA_RELEMBRAR = 14;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function jaInstalado(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    // iOS Safari
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function ehIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function dispensadoRecentemente(): boolean {
  const quando = Number(localStorage.getItem(CHAVE_DISPENSA) || 0);
  return quando > 0 && Date.now() - quando < DIAS_PRA_RELEMBRAR * 24 * 60 * 60 * 1000;
}

/** Banner discreto "Instalar app": Android/Chrome usa o prompt nativo
 *  (beforeinstallprompt); iOS mostra a instrução Compartilhar > Tela de
 *  Início. Dispensável — lembra a dispensa por 14 dias. Some se já
 *  estiver rodando instalado (standalone). */
export function BannerInstalar() {
  const [promptEvento, setPromptEvento] = useState<BeforeInstallPromptEvent | null>(null);
  const [visivel, setVisivel] = useState(false);
  const [saindo, setSaindo] = useState(false);

  useEffect(() => {
    if (jaInstalado() || dispensadoRecentemente()) return;

    const aoPoderInstalar = (e: Event) => {
      e.preventDefault();
      setPromptEvento(e as BeforeInstallPromptEvent);
      setVisivel(true);
    };
    window.addEventListener('beforeinstallprompt', aoPoderInstalar);

    // iOS não tem beforeinstallprompt: mostra a instrução depois de um
    // tempinho, só no Safari móvel (não em navegador embutido).
    let timer: number | undefined;
    if (ehIos()) {
      timer = window.setTimeout(() => setVisivel(true), 4000);
    }

    const aoInstalar = () => setVisivel(false);
    window.addEventListener('appinstalled', aoInstalar);

    return () => {
      window.removeEventListener('beforeinstallprompt', aoPoderInstalar);
      window.removeEventListener('appinstalled', aoInstalar);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  if (!visivel || jaInstalado()) return null;

  const dispensar = () => {
    localStorage.setItem(CHAVE_DISPENSA, String(Date.now()));
    setSaindo(true);
    window.setTimeout(() => setVisivel(false), 200);
  };

  const instalar = async () => {
    if (!promptEvento) return;
    await promptEvento.prompt();
    const { outcome } = await promptEvento.userChoice;
    if (outcome === 'accepted') setVisivel(false);
    else dispensar();
    setPromptEvento(null);
  };

  return (
    <div
      role="dialog"
      aria-label="Instalar o Hoje Vai"
      className={`${saindo ? 'anim-sobe-saindo' : 'anim-sobe'} fixed inset-x-3 bottom-20 lg:bottom-6 lg:left-auto lg:right-6 lg:w-96 z-[60] rounded-2xl border bg-card text-card-foreground shadow-xl p-4 flex items-start gap-3`}
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <Logo size={44} className="shrink-0 rounded-xl" />
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm">Instalar o Hoje Vai</p>
        {promptEvento ? (
          <>
            <p className="text-xs text-muted-foreground mt-0.5">
              Na tela inicial, abre igual app — sem passar pelo navegador.
            </p>
            <button
              onClick={instalar}
              className="press mt-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
            >
              <Download className="h-3.5 w-3.5" /> Instalar app
            </button>
          </>
        ) : (
          <p className="text-xs text-muted-foreground mt-0.5">
            Toque em <Share className="inline h-3.5 w-3.5 -mt-0.5" /> <strong>Compartilhar</strong> e
            depois em <strong>Adicionar à Tela de Início</strong>.
          </p>
        )}
      </div>
      <button
        onClick={dispensar}
        aria-label="Agora não"
        className="shrink-0 rounded-md p-1 text-muted-foreground hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Aviso de conexão: offline o app segue funcionando (dados do cache
 *  + fila de sincronização); online com fila pendente, mostra que tá
 *  sincronizando. */
export function BannerOffline() {
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [pendentes, setPendentes] = useState(() => pendentesOffline());

  useEffect(() => {
    const caiu = () => setOffline(true);
    const voltou = () => setOffline(false);
    window.addEventListener('offline', caiu);
    window.addEventListener('online', voltou);
    const parar = aoMudarFila(setPendentes);
    return () => {
      window.removeEventListener('offline', caiu);
      window.removeEventListener('online', voltou);
      parar();
    };
  }, []);

  if (!offline && pendentes === 0) return null;

  return (
    <div
      role="status"
      className="anim-desce fixed inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-center text-xs font-semibold text-amber-950"
      style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))' }}
    >
      {offline ? (
        <>
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          Sem internet — pode usar normal, sincroniza quando voltar
          {pendentes > 0 ? ` (${pendentes} ${pendentes === 1 ? 'mudança esperando' : 'mudanças esperando'})` : ''}.
        </>
      ) : (
        <>
          <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
          Sincronizando {pendentes} {pendentes === 1 ? 'mudança' : 'mudanças'}…
        </>
      )}
    </div>
  );
}
