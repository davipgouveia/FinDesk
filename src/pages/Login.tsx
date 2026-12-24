import { useState } from 'react';
import { Logo, NomeApp } from '../components/Logo';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { sileo as toast } from '../components/ui/toast/toaster';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      toast.error('Erro ao fazer login. Verifique suas credenciais.');
    } else {
      toast.success('Login realizado com sucesso!');
      navigate('/hoje');
    }
    setLoading(false);
  };

  return (
    <div className="anim-pagina flex min-h-tela w-full bg-background">
      <div className="flex w-full flex-col justify-center px-4 sm:px-6 lg:flex-none lg:w-1/2 lg:px-20 xl:px-24">
        <div className="mx-auto w-full max-w-sm lg:w-96">
          <div>
            <h2 className="font-serif text-[32px] font-medium leading-tight tracking-tight text-foreground">
              Bem-vindo(a) de volta!
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Bora fazer o dia acontecer — a dois.
            </p>
          </div>

          <div className="mt-8">
            <form onSubmit={handleLogin} className="space-y-6">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  E-mail
                </label>
                <div className="mt-1">
                  <Input
                    id="email"
                    type="email"
                    placeholder="voce@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="h-11"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Senha
                  </label>
                  <Link to="/esqueci-senha" className="text-sm font-medium font-medium text-amber-700 underline-offset-4 hover:underline dark:text-amber-400">
                    Esqueceu a senha?
                  </Link>
                </div>
                <div className="mt-1">
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="h-11"
                  />
                </div>
              </div>

              <Button type="submit" className="w-full h-11 text-base" disabled={loading}>
                {loading ? 'Entrando...' : 'Entrar na minha conta'}
              </Button>
            </form>

            <div className="mt-6 text-center text-sm text-slate-500">
              Ainda não tem conta?{' '}
              <Link to="/cadastro" className="font-semibold font-medium text-amber-700 underline-offset-4 hover:underline dark:text-amber-400">
                Criar uma conta
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="relative hidden w-0 flex-1 lg:block">
        <div className="absolute inset-0 bg-[#0a0f1e]" />
        <div className="absolute inset-0 flex flex-col justify-center px-16 text-white z-10">
          <div className="mb-8">
            <div className="flex items-center gap-3"><Logo size={56} /><NomeApp className="text-3xl text-white" /></div>
          </div>
          <h1 className="mb-4 font-serif text-5xl font-medium leading-[1.12] tracking-tight">Um dia de cada vez,<br />juntos. 💛</h1>
          <p className="text-lg leading-relaxed text-slate-300 max-w-md">Capture rápido, veja o dia e mantenham a rotina juntos, sem complicar.</p>
        </div>
      </div>
    </div>
  );
}
