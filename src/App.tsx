import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
// Toaster (com framer-motion pro arrastar) fora do bundle inicial.
const Toaster = lazy(() =>
  import('./components/ui/toast/toaster').then((m) => ({ default: m.Toaster })),
);

import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Logo } from './components/Logo';

// Code-splitting por rota: cada tela vira um chunk próprio, carregado
// só quando aberta — o JS inicial cai bastante no mobile.
const Login = lazy(() => import('./pages/Login'));
const Cadastro = lazy(() => import('./pages/Cadastro'));
const EsqueciSenha = lazy(() => import('./pages/EsqueciSenha'));
const RedefinirSenha = lazy(() => import('./pages/RedefinirSenha'));
const Hoje = lazy(() => import('./pages/Hoje'));
const Capturar = lazy(() => import('./pages/Capturar'));
const Rotina = lazy(() => import('./pages/Rotina'));
const Grupos = lazy(() => import('./pages/Grupos'));
const Configuracoes = lazy(() => import('./pages/Configuracoes'));
const NotFound = lazy(() => import('./pages/NotFound'));

import { ThemeToggleFloat } from './components/ui/ThemeToggleFloat';
import { Splash } from './components/Splash';
import { BannerInstalar, BannerOffline } from './components/PwaBanners';
import { sincronizarFila } from './services/api';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: 1000 * 60 * 60 * 24 * 7, // 7 dias (cache offline persistido)
      staleTime: 1000 * 5, // 5 seconds
      // Offline: usa o cache persistido em vez de pausar/falhar.
      networkMode: 'offlineFirst',
    },
    mutations: {
      // Offline: a escrita roda mesmo assim e cai na fila de
      // sincronização (services/api + lib/filaOffline).
      networkMode: 'always',
    },
  },
});

const persister = createSyncStoragePersister({
  storage: typeof window !== 'undefined' ? window.localStorage : undefined,
});

function CarregandoTela() {
  return (
    <div className="flex min-h-[40dvh] w-full items-center justify-center" role="status" aria-label="Carregando">
      <Logo size={48} className="animate-pulse" />
    </div>
  );
}

function App() {
  // Mobile: teclado virtual não pode cobrir o campo focado.
  useEffect(() => {
    const aoFocar = (e: FocusEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (!alvo || !/^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName)) return;
      if (!window.matchMedia('(pointer: coarse)').matches) return;
      window.setTimeout(() => {
        alvo.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 300);
    };
    document.addEventListener('focusin', aoFocar);
    return () => document.removeEventListener('focusin', aoFocar);
  }, []);

  // Fila offline: sincroniza ao abrir e sempre que a internet voltar.
  useEffect(() => {
    const sincronizar = () => {
      sincronizarFila().then((feitas) => {
        if (feitas > 0) queryClient.invalidateQueries();
      });
    };
    sincronizar();
    window.addEventListener('online', sincronizar);
    return () => window.removeEventListener('online', sincronizar);
  }, []);

  return (
    <ThemeProvider defaultTheme="dark" storageKey="findesk-theme">
      <Splash />
      <BannerOffline />
      <BannerInstalar />
      <ErrorBoundary>
        <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: 1000 * 60 * 60 * 24 * 7 }}>
        <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<CarregandoTela />}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/cadastro" element={<Cadastro />} />
            <Route path="/esqueci-senha" element={<EsqueciSenha />} />
            <Route path="/redefinir-senha" element={<RedefinirSenha />} />

            <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
              <Route index element={<Navigate to="/hoje" replace />} />
              <Route path="hoje" element={<Hoje />} />
              <Route path="capturar" element={<Capturar />} />
              <Route path="rotina" element={<Rotina />} />
              <Route path="grupos" element={<Grupos />} />
              <Route path="configuracoes" element={<Configuracoes />} />
              {/* Rotas legadas do FinDesk clínica */}
              <Route path="dashboard" element={<Navigate to="/hoje" replace />} />
              <Route path="pendencias" element={<Navigate to="/hoje" replace />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          <Suspense fallback={null}><Toaster position="top-right" /></Suspense>
          <ThemeToggleFloat />
        </BrowserRouter>
        </AuthProvider>
        </PersistQueryClientProvider>
      </ErrorBoundary>
    </ThemeProvider>
  );
}

export default App;
