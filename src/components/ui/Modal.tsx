import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from './Button';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  maxWidth?: string;
}

/**
 * Modal com animação em CSS puro (slide-up + fade, saída suave) —
 * sem framer-motion, pra não puxar o vendor-motion pra tela de Grupos.
 */
export function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-lg' }: ModalProps) {
  const [montado, setMontado] = useState(isOpen);
  const [saindo, setSaindo] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMontado(true);
      setSaindo(false);
      document.body.style.overflow = 'hidden';
      return;
    }
    if (!montado) return;
    setSaindo(true);
    document.body.style.overflow = 'unset';
    const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = window.setTimeout(() => { setMontado(false); setSaindo(false); }, reduzido ? 0 : 200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => () => { document.body.style.overflow = 'unset'; }, []);

  if (!montado) return null;

  // Portal pro body: sem isso, ancestral com transform/backdrop-filter (cards
  // da lista) prende o fixed e o popup fica translúcido atrás dos itens.
  return createPortal(
    <>
      <div
        onClick={onClose}
        className={`fixed inset-0 z-[100] bg-black/50 dark:bg-black/70 backdrop-blur-sm ${
          saindo ? 'anim-fade-saindo' : 'anim-fade'
        }`}
      />
      <div className="fixed inset-0 z-[101] flex items-end sm:items-center justify-center p-4 pointer-events-none">
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className={`w-[95%] sm:w-full ${maxWidth} bg-popover text-card-foreground rounded-2xl sm:rounded-3xl shadow-2xl shadow-black/30 border border-border/60 pointer-events-auto flex flex-col max-h-[85vh] sm:max-h-[90vh] overflow-hidden ${
            saindo ? 'anim-sobe-saindo' : 'anim-sobe'
          }`}
        >
          <div className="flex items-center justify-between px-4 py-4 sm:px-6 sm:py-5 border-b border-border/60 shrink-0">
            {title && <h2 className="text-lg sm:text-xl font-semibold tracking-tight">{title}</h2>}
            <Button variant="ghost" size="icon" onClick={onClose} className="h-10 w-10 sm:h-8 sm:w-8 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 ml-auto flex items-center justify-center">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="p-4 sm:p-6 overflow-y-auto">
            {children}
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
