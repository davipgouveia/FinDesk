// Hoje Vai — Edge Function `enviar-push` (Web Push de verdade).
//
// Modos (POST JSON):
//  - { tipo: 'lembretes' }  → tarefas de hoje com hora == agora (BRT),
//                             avisa dono + membros do grupo. Cron: a cada minuto.
//  - { tipo: 'resumo' }     → resumo da manhã por usuário. Cron: 07:00 BRT.
//  - { tipo: 'cutucada', ids: [...] } → push pra quem foi cutucado.
//  - { tipo: 'reacao',   ids: [...] } → push pra quem concluiu a tarefa.
//  - { tipo: 'teste' }    → push de teste pros aparelhos do próprio usuário.
//
// Autorização:
//  - lembretes/resumo: header `x-cron-secret` == secret PUSH_CRON_SECRET
//    (o pg_cron manda; ver supabase/cron.sql).
//  - cutucada/reacao: JWT do usuário logado (o app invoca); a função
//    confere no banco que o evento é dele antes de enviar.
//
// Configuração: o par VAPID e o segredo do cron são gerados pelo
// próprio servidor (POST /setup-push da função `api`) e ficam na
// tabela push_config, que só a service_role alcança. Ninguém cola
// chave na mão. Secrets VAPID_*/PUSH_CRON_SECRET, se definidos no
// painel, têm prioridade (caminho manual antigo).
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já vêm do ambiente.
//
// Deploy: supabase functions deploy enviar-push --no-verify-jwt
// (ou colar este arquivo no editor de Edge Functions do painel,
// com Verify JWT desligado: quem autoriza é o x-cron-secret no
// modo cron e o JWT do usuário conferido aqui dentro nos eventos).

// @ts-nocheck — runtime Deno do Supabase, fora do tsconfig do front.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL'),
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
);

/** Config do push: secrets do painel ou tabela push_config. */
let configCache: { cronSecret: string | null } | null = null;
async function carregarConfig(): Promise<{ cronSecret: string | null } | null> {
  if (configCache) return configCache;
  let publica = Deno.env.get('VAPID_PUBLIC_KEY');
  let privada = Deno.env.get('VAPID_PRIVATE_KEY');
  let cronSecret = Deno.env.get('PUSH_CRON_SECRET') || null;
  if (!publica || !privada || !cronSecret) {
    const { data } = await supabase
      .from('push_config')
      .select('vapid_publica, vapid_privada, cron_secret')
      .eq('id', 1)
      .maybeSingle();
    if (data) {
      publica = publica || data.vapid_publica;
      privada = privada || data.vapid_privada;
      cronSecret = cronSecret || data.cron_secret;
    }
  }
  if (!publica || !privada) return null;
  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT') || 'mailto:hoje-vai@exemplo.com',
    publica,
    privada,
  );
  configCache = { cronSecret };
  return configCache;
}

const TZ = 'America/Sao_Paulo';
const agoraBRT = () => new Date(new Date().toLocaleString('en-US', { timeZone: TZ }));
const hojeBRT = () => {
  const d = agoraBRT();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function enviarPara(usuarioIds: string[], payload: object): Promise<number> {
  const ids = [...new Set(usuarioIds)].filter(Boolean);
  if (!ids.length) return 0;
  const { data: subs } = await supabase
    .from('push_subscriptions')
    .select('*')
    .in('usuario_id', ids);
  let enviados = 0;
  for (const sub of subs ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
      );
      enviados++;
    } catch (e) {
      // 404/410 = subscription morta: limpa pra não tentar pra sempre.
      if (e?.statusCode === 404 || e?.statusCode === 410) {
        await supabase.from('push_subscriptions').delete().eq('id', sub.id);
      }
    }
  }
  return enviados;
}

/** Marca aviso como enviado; false se já tinha sido (dedupe do cron). */
async function registrarAviso(chave: string): Promise<boolean> {
  const { error } = await supabase.from('push_avisos').insert([{ chave }]);
  return !error;
}

async function membrosDoGrupo(grupoId: string | null): Promise<string[]> {
  if (!grupoId) return [];
  const { data } = await supabase
    .from('grupo_membros')
    .select('usuario_id')
    .eq('grupo_id', grupoId);
  return (data ?? []).map((m) => m.usuario_id);
}

async function lembretes(): Promise<number> {
  const hoje = hojeBRT();
  const agora = agoraBRT();
  const hhmm = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
  const { data: tarefas } = await supabase
    .from('tarefas')
    .select('*')
    .eq('data', hoje)
    .is('feito_em', null)
    .not('hora', 'is', null);
  let total = 0;
  for (const t of tarefas ?? []) {
    if (String(t.hora).slice(0, 5) !== hhmm) continue;
    if (!(await registrarAviso(`lembrete:${t.id}:${hoje}:${hhmm}`))) continue;
    const destinatarios = [t.dono_id, ...(await membrosDoGrupo(t.grupo_id))];
    total += await enviarPara(destinatarios, {
      titulo: `⏰ ${t.titulo}`,
      corpo: 'É agora. Um passo de cada vez 💛',
      url: '/hoje',
      tag: `tarefa-${t.id}`,
    });
  }
  return total;
}

async function resumo(): Promise<number> {
  const hoje = hojeBRT();
  const { data: tarefas } = await supabase
    .from('tarefas')
    .select('*')
    .is('feito_em', null)
    .or(`data.eq.${hoje},data.lt.${hoje}`);
  const porUsuario = new Map<string, number>();
  for (const t of tarefas ?? []) {
    const pessoas = t.grupo_id ? await membrosDoGrupo(t.grupo_id) : [t.dono_id];
    for (const p of pessoas) porUsuario.set(p, (porUsuario.get(p) ?? 0) + 1);
  }
  let total = 0;
  for (const [usuario, n] of porUsuario) {
    if (!(await registrarAviso(`resumo:${usuario}:${hoje}`))) continue;
    total += await enviarPara([usuario], {
      titulo: 'Bom dia! ☀️ Hoje vai 💛',
      corpo: n === 1 ? 'Você tem 1 coisa pra hoje. Uma de cada vez.' : `Você tem ${n} coisas pra hoje. Uma de cada vez.`,
      url: '/hoje',
      tag: 'resumo-manha',
    });
  }
  return total;
}

async function evento(tipo: string, ids: string[], usuarioId: string): Promise<number> {
  let total = 0;
  if (tipo === 'cutucada') {
    const { data: cutucadas } = await supabase
      .from('cutucadas')
      .select('*, tarefas(titulo)')
      .in('id', ids)
      .eq('de_id', usuarioId); // só o autor dispara o push das próprias cutucadas
    for (const c of cutucadas ?? []) {
      total += await enviarPara([c.para_id], {
        titulo: 'Cutucada 👀',
        corpo: `E aí? “${c.tarefas?.titulo ?? 'tarefa'}” tá te esperando 💛`,
        url: '/hoje',
        tag: `cutucada-${c.tarefa_id}`,
      });
    }
  } else if (tipo === 'reacao') {
    const { data: reacoes } = await supabase
      .from('reacoes')
      .select('*, tarefas(titulo, concluida_por, dono_id)')
      .in('id', ids)
      .eq('usuario_id', usuarioId);
    for (const r of reacoes ?? []) {
      const destino = r.tarefas?.concluida_por || r.tarefas?.dono_id;
      if (!destino || destino === usuarioId) continue;
      total += await enviarPara([destino], {
        titulo: '❤️ Reagiram à sua tarefa',
        corpo: `“${r.tarefas?.titulo ?? 'Tarefa'}” ganhou um coração 💛`,
        url: '/hoje',
        tag: `reacao-${r.tarefa_id}`,
      });
    }
  }
  return total;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method.toUpperCase() === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }
  const json = (obj: object, status = 200) =>
    new Response(JSON.stringify(obj), {
      status,
      headers: { 'Content-Type': 'application/json', ...CORS },
    });
  try {
    const config = await carregarConfig();
    if (!config) return json({ erro: 'push ainda não configurado no servidor' }, 503);
    const body = await req.json().catch(() => ({}));
    const { tipo, ids } = body ?? {};

    if (tipo === 'lembretes' || tipo === 'resumo') {
      if (!config.cronSecret || req.headers.get('x-cron-secret') !== config.cronSecret) {
        return json({ erro: 'não autorizado' }, 401);
      }
      const enviados = tipo === 'lembretes' ? await lembretes() : await resumo();
      return json({ ok: true, tipo, enviados });
    }

    if (tipo === 'cutucada' || tipo === 'reacao' || tipo === 'teste') {
      const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
      const { data: userData } = await supabase.auth.getUser(token);
      if (!userData?.user) return json({ erro: 'não autorizado' }, 401);
      if (tipo === 'teste') {
        // Só pros aparelhos do próprio usuário logado.
        const enviados = await enviarPara([userData.user.id], {
          titulo: '🔔 Notificação de teste',
          corpo: 'Funcionou! O Hoje Vai consegue te avisar mesmo com o app fechado 💛',
          url: '/hoje',
          tag: 'teste-push',
        });
        return json({ ok: true, tipo, enviados });
      }
      const enviados = await evento(tipo, Array.isArray(ids) ? ids : [], userData.user.id);
      return json({ ok: true, tipo, enviados });
    }

    return json({ erro: 'tipo desconhecido' }, 400);
  } catch (e) {
    return json({ erro: String(e?.message ?? e) }, 500);
  }
});
