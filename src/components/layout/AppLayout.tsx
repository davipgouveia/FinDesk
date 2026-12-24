import { useEffect } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { CalendarRange, Flame, LogOut, PlusCircle, Settings, Sun, Users } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from '../ui/Button';
import packageJson from '../../../package.json';
import { useNotificacoesLocais } from '../../hooks/useNotificacoesLocais';
import { useGrupos } from '../../hooks/useGrupos';
import { useTarefas } from '../../hooks/useTarefas';
import { calcularStreak } from '../../lib/streak';
import { Logo, NomeApp } from '../Logo';

const NAV = [
  { name: 'Hoje', href: '/hoje', icon: Sun, tecla: '1' },
  { name: 'Capturar', href: '/capturar', icon: PlusCircle, tecla: '2' },
  { name: 'Rotina', href: '/rotina', icon: CalendarRange, tecla: '3' },
  { name: 'Grupos', href: '/grupos', icon: Users, tecla: '4' },
  { name: 'Config', href: '/configuracoes', icon: Settings, tecla: '5' },
];

export const AppLayout = () => {
  const { signOut, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { data: grupos } = useGrupos();
  const { data: tarefas } = useTarefas();
  const streak = tarefas?.length ? calcularStreak(tarefas) : null;

  useNotificacoesLocais();

  // Atalhos de teclado (desktop): N nova tarefa, / captura rápida, 1–5 navegação.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (alvo && (/^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName) || alvo.isContentEditable)) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        navigate('/capturar');
      } else if (e.key === '/') {
        e.preventDefault();
        navigate('/hoje');
        window.setTimeout(() => document.getElementById('captura-rapida')?.focus(), 80);
      } else {
        const item = NAV.find((n) => n.tecla === e.key);
        if (item) navigate(item.href);
      }
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [navigate]);

  return (
    <div className="flex min-h-tela bg-background text-foreground transition-colors">
      {/* Sidebar: rail de ícones no tablet, completa no desktop */}
      <aside className="fixed inset-y-0 left-0 z-50 hidden w-20 flex-col border-r border-border/50 bg-card/40 backdrop-blur-xl md:flex lg:w-72">
        <div className="flex h-20 items-center justify-center border-b border-border/50 px-3 lg:justify-start lg:px-6">
          <Link to="/hoje" className="flex items-center gap-2.5 rounded-xl" aria-label="Hoje Vai — ir pra tela Hoje">
            <Logo size={34} />
            <span className="hidden lg:block">
              <NomeApp className="text-lg" />
              <span className="block text-[11px] leading-tight text-muted-foreground">Um dia de cada vez, juntos.</span>
            </span>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto py-5">
          <p className="hidden px-6 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70 lg:block">
            Menu
          </p>
          <nav className="grid gap-1 px-3 lg:px-4" aria-label="Navegação principal">
            {NAV.map((item) => {
              const isActive = location.pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  title={`${item.name} (${item.tecla})`}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'press relative flex min-h-11 items-center justify-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors lg:justify-start',
                    isActive
                      ? 'bg-secondary/80 text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                  )}
                >
                  {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-marca" />}
                  <item.icon className="h-5 w-5 shrink-0 lg:h-4 lg:w-4" />
                  <span className="hidden flex-1 lg:block">{item.name}</span>
                  <kbd className="hidden rounded-md border border-border/70 bg-background/50 px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground lg:block">
                    {item.tecla}
                  </kbd>
                </Link>
              );
            })}
          </nav>

          {/* Streak + grupos: só na sidebar completa */}
          <div className="mt-8 hidden space-y-6 px-6 lg:block">
            {streak && (streak.atual > 0 || streak.recorde > 0) && (
              <div className="rounded-2xl border border-border/50 bg-card/45 p-4">
                <p className="text-marca inline-flex items-center gap-1.5 font-serif text-2xl font-medium">
                  <Flame className="pulso-suave h-5 w-5 text-amber-500" fill="currentColor" />
                  {streak.atual} {streak.atual === 1 ? 'dia' : 'dias'}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {streak.fezHoje ? 'Hoje já conta 💛' : 'Faz uma coisinha hoje pra manter 🔥'}
                  {streak.recorde > streak.atual ? ` Recorde: ${streak.recorde}.` : ''}
                </p>
              </div>
            )}

            <div>
              <p className="pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
                Seus grupos
              </p>
              {(grupos ?? []).length === 0 ? (
                <Link to="/grupos" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  Criar o primeiro grupo
                </Link>
              ) : (
                <ul className="space-y-1">
                  {(grupos ?? []).map((g) => (
                    <li key={g.id}>
                      <Link
                        to="/grupos"
                        className="flex min-h-11 items-center gap-2.5 rounded-xl px-2 text-sm text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-foreground">
                          {g.nome.trim().charAt(0).toUpperCase() || 'G'}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{g.nome}</span>
                        <span className="text-[11px]">{g.membros.length}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <p className="text-[11px] leading-relaxed text-muted-foreground/70">
              Atalhos: <kbd className="rounded border border-border/70 px-1">N</kbd> nova tarefa ·{' '}
              <kbd className="rounded border border-border/70 px-1">/</kbd> captura rápida
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1 border-t border-border/50 p-3 lg:p-4">
          <div className="hidden truncate px-3 py-2 text-xs font-medium text-muted-foreground lg:block">{user?.email}</div>
          <Button
            variant="ghost"
            title="Sair"
            className="w-full justify-center text-muted-foreground hover:bg-destructive/10 hover:text-destructive lg:justify-start"
            onClick={signOut}
          >
            <LogOut className="h-4 w-4 lg:mr-3" />
            <span className="hidden lg:inline">Sair</span>
          </Button>
          <div className="mt-1 hidden text-center text-[10px] text-muted-foreground opacity-50 lg:block">
            v{packageJson.version}
          </div>
        </div>
      </aside>

      {/* Conteúdo */}
      <main className="flex min-w-0 flex-1 flex-col md:pl-20 lg:pl-72">
        <header className="sticky top-0 z-30 flex min-h-16 shrink-0 items-center justify-between border-b border-border/40 bg-background/70 px-5 pt-safe backdrop-blur-xl md:px-8 lg:px-10">
          <span className="flex items-center gap-2 md:hidden">
            <Logo size={28} /><NomeApp className="text-lg" />
          </span>
          <h1 className="hidden font-serif text-2xl font-medium capitalize tracking-tight md:block">
            {NAV.find((n) => location.pathname.startsWith(n.href))?.name ?? 'Hoje'}
          </h1>
          <Link
            to="/capturar"
            className="press hidden min-h-11 items-center gap-2 rounded-full bg-secondary px-4 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
          >
            <PlusCircle className="h-4 w-4" /> Nova tarefa
            <kbd className="rounded-md border border-border/70 bg-background/50 px-1.5 py-0.5 text-[10px]">N</kbd>
          </Link>
        </header>

        <div className="px-5 py-6 pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:p-8 md:pb-12 lg:px-10 lg:py-10">
          {/* key por rota: cada tela entra com fade + slide curto */}
          <div key={location.pathname} className="anim-pagina mx-auto w-full max-w-[1380px]">
            <Outlet />
          </div>
        </div>
      </main>

      {/* Barra inferior - só mobile */}
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-border/40 bg-background/80 px-2 pb-safe backdrop-blur-xl transition-colors md:hidden">
        <nav className="flex h-16 items-center justify-around" aria-label="Navegação principal">
          {NAV.map((item) => {
            const isActive = location.pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                to={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'press relative flex h-full w-full flex-col items-center justify-center gap-1 transition-colors',
                  isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {isActive && (
                  <span className="anim-fade absolute top-0 h-[3px] w-8 rounded-b-full bg-marca" />
                )}
                <item.icon className={cn('mt-1 h-5 w-5 transition-transform duration-200', isActive && 'scale-110')} />
                <span className="text-[10px] font-medium tracking-wide">{item.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
