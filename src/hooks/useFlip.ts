import { useLayoutEffect, useRef } from 'react';

/**
 * FLIP leve pra lista reorganizar suave (concluir/adiar/filtrar):
 * mede a posição dos filhos [data-flip] antes/depois do render e
 * anima só transform via Web Animations API. Zero dependência.
 * Respeita prefers-reduced-motion.
 */
export function useFlip<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const posicoes = useRef(new Map<string, { x: number; y: number }>());

  useLayoutEffect(() => {
    const raiz = ref.current;
    if (!raiz) return;
    const itens = Array.from(raiz.querySelectorAll<HTMLElement>('[data-flip]'));
    // Cancela animações em curso pra medir a posição real de layout.
    itens.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    const novas = new Map<string, { x: number; y: number }>();
    itens.forEach((el) => {
      const r = el.getBoundingClientRect();
      novas.set(el.dataset.flip!, { x: r.left, y: r.top });
    });

    const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduzido && posicoes.current.size > 0) {
      itens.forEach((el) => {
        const antes = posicoes.current.get(el.dataset.flip!);
        const agora = novas.get(el.dataset.flip!);
        if (!antes || !agora) return;
        const dx = antes.x - agora.x;
        const dy = antes.y - agora.y;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        el.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
          { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      });
    }
    posicoes.current = novas;
  });

  return ref;
}
