import { supabase } from './supabase';

/**
 * Web Push (app fechado): subscription do aparelho salva em
 * push_subscriptions; o envio é da Edge Function `enviar-push`.
 * O par VAPID é gerado pelo próprio servidor (POST /setup-push da
 * função `api`) e a chave pública é buscada em tempo de execução
 * em GET /vapid-publica — ninguém cola chave na mão. A variável
 * VITE_VAPID_PUBLIC_KEY, se definida, tem prioridade (caminho manual).
 */
const vapidDoEnv = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) || '';
// Chave PÚBLICA do par gerado no servidor (push_config) — não é segredo.
// Embutida porque a Edge Function `api` responde sem CORS e o navegador
// bloqueia o fetch de /vapid-publica (visto em 29/12/2026: tela de
// Configurações caía em "sem-chave"). Se o par for regenerado no
// servidor, atualizar aqui ou definir VITE_VAPID_PUBLIC_KEY.
const VAPID_PUBLICA_SERVIDOR =
  'BPjM2Z_AK3wD9UqMFX2n7toCrHl4mgsujeiVWuVtMd8g0R8LDUozpLutgLouv_9HJ4Br4kpsgRee1cFvBvC5fVU';
const CACHE_CHAVE = 'hoje-vai:vapid-publica';
let vapidCache = vapidDoEnv || localStorage.getItem(CACHE_CHAVE) || VAPID_PUBLICA_SERVIDOR;

export async function obterVapidPublica(): Promise<string> {
  if (vapidCache) return vapidCache;
  const base = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
  if (!base) return '';
  try {
    const resposta = await fetch(`${base}/functions/v1/api/vapid-publica`);
    if (!resposta.ok) return '';
    const dados = await resposta.json();
    vapidCache = dados.vapid_publica || '';
    if (vapidCache) localStorage.setItem(CACHE_CHAVE, vapidCache);
  } catch {
    /* sem rede agora: tenta de novo na próxima abertura */
  }
  return vapidCache;
}

export function pushSuportado(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function chaveParaBytes(base64url: string): Uint8Array {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bruto = atob(base64);
  return Uint8Array.from(bruto, (c) => c.charCodeAt(0));
}

export type EstadoPush = 'indisponivel' | 'sem-chave' | 'negado' | 'desativado' | 'ativado';

export async function estadoPush(): Promise<EstadoPush> {
  if (!pushSuportado()) return 'indisponivel';
  if (!(await obterVapidPublica())) return 'sem-chave';
  if (Notification.permission === 'denied') return 'negado';
  const registro = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  const sub = await registro?.pushManager.getSubscription().catch(() => null);
  return sub ? 'ativado' : 'desativado';
}

/** Pede permissão (chamar só de um clique, com explicação na tela) e assina. */
export async function ativarPush(): Promise<void> {
  if (!pushSuportado()) throw new Error('Este aparelho/navegador não suporta push.');
  const vapidPublica = await obterVapidPublica();
  if (!vapidPublica) throw new Error('Push ainda não configurado no servidor.');
  const permissao = await Notification.requestPermission();
  if (permissao !== 'granted') throw new Error('Permissão de notificação negada.');
  const registro = await navigator.serviceWorker.ready;
  const sub =
    (await registro.pushManager.getSubscription()) ??
    (await registro.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: chaveParaBytes(vapidPublica) as BufferSource,
    }));
  const json = sub.toJSON();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error('Usuário não autenticado');
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      usuario_id: userData.user.id,
      endpoint: sub.endpoint,
      p256dh: json.keys?.p256dh ?? '',
      auth: json.keys?.auth ?? '',
      user_agent: navigator.userAgent.slice(0, 200),
    },
    { onConflict: 'endpoint' },
  );
  if (error) throw error;
}

export async function desativarPush(): Promise<void> {
  const registro = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  const sub = await registro?.pushManager.getSubscription().catch(() => null);
  if (sub) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe().catch(() => {});
  }
}

/**
 * Avisa a Edge Function de um evento (cutucada/reação) pra ela
 * disparar o push pros outros. Falha em silêncio: sem push, o
 * aviso continua aparecendo dentro do app.
 */
export async function avisarPushEvento(
  tipo: 'cutucada' | 'reacao',
  ids: string[],
): Promise<void> {
  if (!ids.length) return;
  try {
    await supabase.functions.invoke('enviar-push', { body: { tipo, ids } });
  } catch {
    /* push é bônus; o registro no banco já garante o aviso no app */
  }
}

/** Manda um push de teste pros aparelhos do próprio usuário (prova real). */
export async function enviarPushTeste(): Promise<number> {
  const { data, error } = await supabase.functions.invoke('enviar-push', {
    body: { tipo: 'teste' },
  });
  if (error) throw new Error('Não consegui pedir o teste pro servidor.');
  const enviados = (data as { enviados?: number } | null)?.enviados ?? 0;
  if (!enviados) {
    throw new Error('Nenhum aparelho inscrito pra receber — ativa as notificações primeiro.');
  }
  return enviados;
}
