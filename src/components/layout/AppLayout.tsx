import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { CalendarRange, LogOut, PlusCircle, Settings, Sun, Users } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from '../ui/Button';
import packageJson from '../../../package.json';
import { useNotificacoesLocais } from '../../hooks/useNotificacoesLocais';
import { Logo, NomeApp } from '../Logo';

const NAV = [
  { name: 'Hoje', href: '/hoje', icon: Sun },
  { name: 'Capturar', href: '/capturar', icon: PlusCircle },
  { name: 'Rotina', href: '/rotina', icon: CalendarRange },
  { name: 'Grupos', href: '/grupos', icon: Users },
  { name: 'Config', href: '/configuracoes', icon: Settings },
];

export const AppLayout = () => {
  const { signOut, user } = useAuth();
  const location = useLocation();

  useNotificacoesLocais();

  return (
    <div className="flex min-h-tela bg-background text-foreground transition-colors">
      {/* Sidebar - desktop */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 z-50 w-64 border-r border-border/50 bg-card/40 backdrop-blur-xl flex-col">
        <div className="flex h-20 items-center px-6 border-b border-border/50">
          <span className="flex items-center gap-2.5"><Logo size={32} /><NomeApp className="text-lg" /></span>
        </div>

        <div className="flex-1 overflow-auto py-4">
          <nav className="grid gap-1 px-4">
            {NAV.map((item) => {
              const isActive = location.pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={cn(
                    'press flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-secondary/80 text-foreground'
                      : 'text-muted-foreground hover:bg-secondary hover:text-secondary-foreground',
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-border/50 p-4 flex flex-col gap-2">
          <div className="px-3 py-2 text-xs text-muted-foreground font-medium truncate">{user?.email}</div>
          <Button variant="ghost" className="w-full justify-start text-muted-foreground hover:text-destructive hover:bg-destructive/10" onClick={signOut}>
            <LogOut className="mr-3 h-4 w-4" />
            Sair
          </Button>
          <div className="mt-2 text-center text-[10px] text-muted-foreground opacity-50">
            v{packageJson.version}
          </div>
        </div>
      </aside>

      {/* Conteúdo */}
      <main className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="sticky top-0 z-30 flex min-h-16 shrink-0 items-center pt-safe border-b border-border/40 bg-background/70 backdrop-blur-xl px-5 lg:px-8">
          <span className="flex items-center gap-2 lg:hidden">
            <Logo size={28} /><NomeApp className="text-lg" />
          </span>
          <h1 className="hidden font-serif text-2xl font-medium tracking-tight capitalize lg:block">
            {NAV.find((n) => location.pathname.startsWith(n.href))?.name ?? 'Hoje'}
          </h1>
        </header>

        <div className="px-5 py-6 sm:p-8 pb-[calc(7.5rem+env(safe-area-inset-bottom))] lg:pb-10">
          {/* key por rota: cada tela entra com fade + slide curto */}
          <div key={location.pathname} className="anim-pagina">
            <Outlet />
          </div>
        </div>
      </main>

      {/* Barra inferior - mobile */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-background/80 backdrop-blur-xl border-t border-border/40 px-2 pb-safe transition-colors">
        <nav className="flex items-center justify-around h-16">
          {NAV.map((item) => {
            const isActive = location.pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                to={item.href}
                className={cn(
                  'press flex flex-col items-center justify-center w-full h-full gap-1 transition-colors relative',
                  isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {isActive && (
                  <span className="anim-fade absolute top-0 h-[3px] w-8 rounded-b-full bg-marca" />
                )}
                <item.icon className={cn('h-5 w-5 mt-1 transition-transform duration-200', isActive && 'scale-110')} />
                <span className="text-[10px] font-medium tracking-wide">{item.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
