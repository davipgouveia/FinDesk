import { useEffect } from 'react';
import { useTarefas } from './useTarefas';
import { hojeISO } from '../lib/datas';

/**
 * Lembrete local: com o app aberto/instalado, avisa na hora marcada das
 * tarefas de hoje (Notification API). Não é Web Push — com o app fechado
 * nada chega ainda. Push de verdade (VAPID + Edge Function + cron no
 * Supabase) é a Fase 2, documentada no README.
 */
export function useNotificacoesLocais() {
  const { data: tarefas } = useTarefas();

  useEffect(() => {
    if (!tarefas || !('Notification' in window) || Notification.permission !== 'granted') return;

    const checar = () => {
      const hoje = hojeISO();
      const agora = new Date();
      const hhmm = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
      for (const t of tarefas) {
        if (t.feito_em || t.data !== hoje || !t.hora) continue;
        if (t.hora.slice(0, 5) !== hhmm) continue;
        const chave = `notificado:${t.id}:${hoje}:${hhmm}`;
        if (localStorage.getItem(chave)) continue;
        localStorage.setItem(chave, '1');
        new Notification('⏰ ' + t.titulo, { body: 'É agora. Um passo de cada vez 💛' });
      }
    };

    checar();
    const id = setInterval(checar, 30_000);
    return () => clearInterval(id);
  }, [tarefas]);
}
