import { useEffect, useState } from 'react';
import { Logo, NomeApp } from './Logo';

/**
 * Splash de abertura: caderneta surge com leve "pop", check se desenha na página,
 * nome aparece em seguida. Dura ~1,4s, some sozinha (teto garantido)
 * e respeita prefers-reduced-motion (some quase na hora, sem animar).
 * Não bloqueia o app: renderiza por cima enquanto o resto carrega.
 */
export function Splash() {
  const [visivel, setVisivel] = useState(true);
  const [saindo, setSaindo] = useState(false);

  useEffect(() => {
    const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tempoAnimacao = reduzido ? 150 : 1400;
    const t1 = setTimeout(() => setSaindo(true), tempoAnimacao);
    const t2 = setTimeout(() => setVisivel(false), tempoAnimacao + 350);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (!visivel) return null;

  return (
    <div
      aria-hidden
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-[#0a0f1e] transition-opacity duration-300 ${
        saindo ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <Logo size={128} animado className="splash-logo drop-shadow-[0_16px_40px_rgba(236,72,153,0.35)]" />
      <div className="splash-nome text-center">
        <NomeApp className="text-4xl text-white" />
        <p className="mt-2 text-sm tracking-wide text-slate-400">Um dia de cada vez, juntos — hoje vai 💛</p>
      </div>
    </div>
  );
}
