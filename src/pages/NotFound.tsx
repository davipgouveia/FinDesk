import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Home, ArrowLeft } from 'lucide-react';

export default function NotFound() {
  const navigate = useNavigate();

  return (
    <div className="anim-pagina flex min-h-tela w-full flex-col items-center justify-center bg-background px-4 text-center">
      <div className="space-y-6 max-w-md">
        <h1 className="font-serif text-9xl font-medium text-muted-foreground/25 tracking-tight">
          404
        </h1>
        <div className="space-y-2">
          <h2 className="font-serif text-4xl font-medium tracking-tight text-foreground">
            Página não encontrada
          </h2>
          <p className="text-lg text-slate-600 dark:text-slate-400">
            Desculpe, não conseguimos encontrar a página que você está procurando.
            Pode ter sido movida ou não existe mais.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mt-8">
          <Button 
            onClick={() => navigate(-1)} 
            variant="outline" 
            className="w-full sm:w-auto flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </Button>
          <Button 
            onClick={() => navigate('/hoje')} 
            className="w-full sm:w-auto flex items-center justify-center gap-2"
          >
            <Home className="w-4 h-4" />
            Ir para Início
          </Button>
        </div>
      </div>
    </div>
  );
}
