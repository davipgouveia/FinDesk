import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { Toaster } from './components/ui/toast/toaster';

import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { ErrorBoundary } from './components/ErrorBoundary';

import Login from './pages/Login';
import Cadastro from './pages/Cadastro';
import EsqueciSenha from './pages/EsqueciSenha';
import RedefinirSenha from './pages/RedefinirSenha';
import Hoje from './pages/Hoje';
import Capturar from './pages/Capturar';
import Rotina from './pages/Rotina';
import Grupos from './pages/Grupos';
import Configuracoes from './pages/Configuracoes';
import NotFound from './pages/NotFound';
import { ThemeToggleFloat } from './components/ui/ThemeToggleFloat';
import { Splash } from './components/Splash';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: 1000 * 60 * 60 * 24, // 24 hours
      staleTime: 1000 * 5, // 5 seconds
    },
  },
});

const persister = createSyncStoragePersister({
  storage: typeof window !== 'undefined' ? window.localStorage : undefined,
});

function App() {
  return (
    <ThemeProvider defaultTheme="dark" storageKey="findesk-theme">
      <Splash />
      <ErrorBoundary>
        <PersistQueryClientProvider client={queryClient} persistOptions={{ persister }}>
        <AuthProvider>
        <BrowserRouter>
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
          <Toaster position="top-right" />
          <ThemeToggleFloat />
        </BrowserRouter>
        </AuthProvider>
        </PersistQueryClientProvider>
      </ErrorBoundary>
    </ThemeProvider>
  );
}

export default App;
