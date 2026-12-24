import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';

/** Botão flutuante de tema — animação em CSS puro (sem framer-motion,
 *  pra não pesar o bundle inicial no mobile). */
export function ThemeToggleFloat() {
  const { theme, setTheme } = useTheme();
  const [expanded, setExpanded] = useState(false);

  const toggleTheme = () => {
    setExpanded(true);
    setTheme(theme === 'dark' ? 'light' : 'dark');
    // Retorna a ficar escondido depois da animação
    setTimeout(() => {
      setExpanded(false);
    }, 1500);
  };

  return (
    <button
      onClick={toggleTheme}
      style={{ transform: `translateX(${expanded ? '0%' : '60%'})` }}
      className="fixed right-0 bottom-24 z-[100] flex h-14 w-14 items-center justify-start pl-2 rounded-l-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl text-foreground shadow-[0_4px_24px_rgba(0,0,0,0.1)] border border-r-0 border-white/40 dark:border-white/10 transition-transform duration-300 ease-out hover:!translate-x-[20%]"
      title="Alternar Tema"
      aria-label="Alternar tema"
    >
      <span key={theme} className="tema-icone">
        {theme === 'dark' ? (
          <Sun className="h-7 w-7 text-yellow-500" />
        ) : (
          <Moon className="h-7 w-7 text-indigo-500" />
        )}
      </span>
    </button>
  );
}
