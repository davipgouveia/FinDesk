// Hoje Vai — API pessoal pro Muse (estilo MyDinDin), 24/12/2026.
//
// Autenticação: header `Authorization: Bearer hv_...` com o token
// gerado em Configurações → API pro Muse. No banco fica só o
// SHA-256 do token (tabela api_tokens, database/schema-api.sql);
// esta função roda com service_role, confere o hash e age como o
// dono do token, filtrando TUDO pelos grupos dele — tarefa de
// grupo do qual ele não é membro simplesmente não existe aqui.
//
// Endpoints (base: https://<ref>.supabase.co/functions/v1/api):
//   GET   /tarefas?quando=hoje|pendentes|todas&grupo=<id|nome|pessoais>
//   POST  /tarefas            { titulo, data?, hora?, recorrencia?,
//                               recorrencia_dias?, grupo_id? | grupo?,
//                               prioridade?, urgente?, importante? }
//   PATCH /tarefas/:id/concluir   (recorrente gera a próxima)
//   POST  /tarefas/:id/adiar      { destino: 'amanha'|'mais1h'|'segunda' }
//   POST  /tarefas/:id/cutucar    (só tarefa de grupo; anti-spam 4h)
//   GET   /grupos             (com codigo_convite, igual à tela Grupos)
//   POST  /grupos             { nome, nome_exibicao? } → cria grupo,
//                               dono = dono do token, devolve o código
//   POST  /grupos/entrar      { codigo, nome_exibicao? } → entra no
//                               grupo do código (idempotente)
//   GET   /resumo             (hoje + atrasadas + streak)
//   GET   /vapid-publica      (pública, sem token: chave pública do push)
//   POST  /setup-push         (gera o par VAPID + segredo do cron no
//                              servidor, uma única vez; devolve só a pública)
// Sem DELETE de propósito: excluir só com confirmação do Davi.
//
// Deploy (JWT do Supabase desligado — quem autentica é o token hv_):
//   supabase functions deploy api --no-verify-jwt
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já vêm do ambiente.

// @ts-nocheck — runtime Deno do Supabase, fora do tsconfig do front.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL'),
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
);

const TZ = 'America/Sao_Paulo';
const agoraBRT = () => new Date(new Date().toLocaleString('en-US', { timeZone: TZ }));
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hojeBRT = () => iso(agoraBRT());
const somarDias = (dataIso: string, dias: number) => {
  const [y, m, d] = dataIso.split('-').map(Number);
  return iso(new Date(y, m - 1, d + dias));
};
const diaDaSemana = (dataIso: string) => {
  const [y, m, d] = dataIso.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
};

// CORS: o app (outra origem) busca /vapid-publica no navegador.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
const erro = (status: number, mensagem: string) => json({ erro: mensagem }, status);

async function sha256Hex(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64url = (texto: string) =>
  Uint8Array.from(atob(texto.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/**
 * Gera o par VAPID (P-256) no servidor. A pública é o ponto EC não
 * comprimido (0x04 || x || y) em base64url e a privada é o `d` do
 * JWK — mesmo formato do scripts/gerar-vapid.mjs e do web-push.
 */
async function gerarParVapid(): Promise<{ publica: string; privada: string }> {
  const par = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'],
  );
  const pub = await crypto.subtle.exportKey('jwk', par.publicKey);
  const priv = await crypto.subtle.exportKey('jwk', par.privateKey);
  const ponto = new Uint8Array(65);
  ponto[0] = 4;
  ponto.set(deB64url(pub.x), 1);
  ponto.set(deB64url(pub.y), 33);
  return { publica: b64url(ponto), privada: priv.d };
}

/** Próxima ocorrência recorrente — mesma regra do app (src/lib/datas.ts). */
function proximaOcorrencia(t: any): string | null {
  if (!t.recorrencia || t.recorrencia === 'nenhuma') return null;
  const hoje = hojeBRT();
  const cursor = t.data && t.data > hoje ? t.data : hoje;
  if (t.recorrencia === 'diaria') return somarDias(cursor, 1);
  if (t.recorrencia === 'semanal') return somarDias(cursor, 7);
  const dias = t.recorrencia_dias?.length ? t.recorrencia_dias : [diaDaSemana(cursor)];
  for (let i = 1; i <= 7; i++) {
    const cand = somarDias(cursor, i);
    if (dias.includes(diaDaSemana(cand))) return cand;
  }
  return somarDias(cursor, 7);
}

/** Streak gentil — mesma regra do app (src/lib/streak.ts). */
function calcularStreak(tarefas: any[]) {
  const dias = new Set<string>();
  for (const t of tarefas) {
    if (!t.feito_em) continue;
    dias.add(iso(new Date(new Date(t.feito_em).toLocaleString('en-US', { timeZone: TZ }))));
  }
  const hoje = hojeBRT();
  let atual = 0;
  let cursor = dias.has(hoje) ? hoje : somarDias(hoje, -1);
  while (dias.has(cursor)) { atual++; cursor = somarDias(cursor, -1); }
  let recorde = 0, corrida = 0;
  for (const dia of [...dias].sort()) {
    corrida = dias.has(somarDias(dia, -1)) ? corrida + 1 : 1;
    recorde = Math.max(recorde, corrida);
  }
  return { atual, recorde: Math.max(recorde, atual), fez_hoje: dias.has(hoje) };
}

Deno.serve(async (req: Request) => {
  if (req.method.toUpperCase() === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }
  const url = new URL(req.url);
  // .../functions/v1/api/<rota> → rota = o que vem depois de /api
  const partes = url.pathname.split('/').filter(Boolean);
  const idx = partes.lastIndexOf('api');
  const rota = partes.slice(idx + 1);
  const metodo = req.method.toUpperCase();

  if (metodo === 'DELETE') {
    return erro(405, 'DELETE não existe nesta API de propósito: excluir só com confirmação do Davi, pelo app.');
  }

  // GET /vapid-publica — pública de propósito (o app busca antes do
  // login pra assinar o push; chave pública não é segredo).
  if (metodo === 'GET' && rota.join('/') === 'vapid-publica') {
    const { data: config } = await supabase
      .from('push_config').select('vapid_publica').eq('id', 1).maybeSingle();
    if (!config) return erro(404, 'Push ainda não configurado no servidor.');
    return json({ vapid_publica: config.vapid_publica });
  }

  // --- Autenticação pelo token pessoal ---
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  if (!token.startsWith('hv_') || token.length < 20) {
    return erro(401, 'Token ausente ou inválido. Gere um em Configurações → API pro Muse e mande como Authorization: Bearer hv_...');
  }
  const hash = await sha256Hex(token);
  const { data: registro } = await supabase
    .from('api_tokens')
    .select('id, usuario_id, nome, revogado_em')
    .eq('token_hash', hash)
    .maybeSingle();
  if (!registro || registro.revogado_em) {
    return erro(401, 'Token inválido ou revogado.');
  }
  const usuarioId = registro.usuario_id as string;
  // Último uso (best-effort, não bloqueia a resposta)
  supabase.from('api_tokens')
    .update({ ultimo_uso: new Date().toISOString() })
    .eq('id', registro.id)
    .then(() => {}, () => {});

  // --- Grupos do dono do token: a fronteira de tudo ---
  const { data: membros } = await supabase
    .from('grupo_membros')
    .select('grupo_id, papel, nome_exibicao, grupos(id, nome, recado, codigo_convite)')
    .eq('usuario_id', usuarioId);
  const meusGrupos = (membros ?? []).map((m: any) => ({
    id: m.grupo_id,
    nome: m.grupos?.nome ?? 'grupo',
    recado: m.grupos?.recado ?? null,
    codigo_convite: m.grupos?.codigo_convite ?? null,
    meu_papel: m.papel,
    meu_nome: m.nome_exibicao,
  }));
  const idsGrupos = meusGrupos.map((g) => g.id);

  /** Tarefas visíveis pro dono do token: pessoais dele + dos grupos dele. */
  const queryVisiveis = () => {
    let q = supabase.from('tarefas').select('*');
    q = idsGrupos.length
      ? q.or(`and(grupo_id.is.null,dono_id.eq.${usuarioId}),grupo_id.in.(${idsGrupos.join(',')})`)
      : q.is('grupo_id', null).eq('dono_id', usuarioId);
    return q;
  };
  const tarefaVisivel = async (id: string) => {
    const { data } = await queryVisiveis().eq('id', id).maybeSingle();
    return data;
  };
  const resolverGrupo = (ref: unknown) => {
    if (ref === undefined || ref === null || ref === '' || ref === 'pessoais' || ref === 'pessoal') return null;
    const texto = String(ref).trim().toLowerCase();
    return meusGrupos.find((g) => g.id === ref || g.nome.toLowerCase() === texto) ?? undefined;
  };

  try {
    // POST /setup-push — gera VAPID + segredo do cron no servidor,
    // uma única vez. Se já existe configuração, devolve a pública
    // atual sem trocar nada (trocar o par invalidaria as assinaturas).
    if (metodo === 'POST' && rota.join('/') === 'setup-push') {
      const { data: existente } = await supabase
        .from('push_config').select('vapid_publica').eq('id', 1).maybeSingle();
      if (existente) {
        return json({ vapid_publica: existente.vapid_publica, ja_existia: true });
      }
      const par = await gerarParVapid();
      const cronSecret = b64url(crypto.getRandomValues(new Uint8Array(32)));
      const { error } = await supabase.from('push_config').insert([{
        id: 1,
        vapid_publica: par.publica,
        vapid_privada: par.privada,
        cron_secret: cronSecret,
      }]);
      if (error) {
        // Corrida: outra chamada configurou primeiro. Vale a dela.
        const { data: atual } = await supabase
          .from('push_config').select('vapid_publica').eq('id', 1).maybeSingle();
        if (atual) return json({ vapid_publica: atual.vapid_publica, ja_existia: true });
        throw error;
      }
      return json({ vapid_publica: par.publica, ja_existia: false }, 201);
    }

    // GET /grupos
    if (metodo === 'GET' && rota.join('/') === 'grupos') {
      const grupos = [];
      for (const g of meusGrupos) {
        const { data: colegas } = await supabase
          .from('grupo_membros')
          .select('usuario_id, papel, nome_exibicao')
          .eq('grupo_id', g.id);
        grupos.push({ ...g, membros: colegas ?? [] });
      }
      return json({ grupos });
    }

    // POST /grupos — cria grupo com o dono do token como dono,
    // mesmo efeito da RPC criar_grupo do app (que exige auth.uid()).
    if (metodo === 'POST' && rota.join('/') === 'grupos') {
      const corpo = await req.json().catch(() => ({}));
      const nome = String(corpo?.nome ?? '').trim();
      if (!nome || nome.length > 60) {
        return erro(400, 'Dá um nome pro grupo (1 a 60 caracteres) 🙂');
      }
      const nomeExibicao = String(corpo?.nome_exibicao ?? '').trim().slice(0, 60) || 'Eu';
      // Código de convite é gerado pelo banco; colisão é raríssima,
      // mas tenta de novo igual à RPC.
      let grupo = null;
      for (let tentativa = 0; tentativa < 5 && !grupo; tentativa++) {
        const { data, error } = await supabase
          .from('grupos')
          .insert([{ nome, criado_por: usuarioId }])
          .select('id, nome, codigo_convite, created_at')
          .single();
        if (!error) grupo = data;
        else if (error.code !== '23505') throw error;
      }
      if (!grupo) return erro(500, 'Não consegui gerar um código de convite único. Tenta de novo.');
      const { error: erroMembro } = await supabase
        .from('grupo_membros')
        .insert([{ grupo_id: grupo.id, usuario_id: usuarioId, papel: 'dono', nome_exibicao: nomeExibicao }]);
      if (erroMembro) {
        // Sem o dono como membro o grupo fica órfão — desfaz.
        await supabase.from('grupos').delete().eq('id', grupo.id);
        throw erroMembro;
      }
      return json({ grupo }, 201);
    }

    // POST /grupos/entrar — entra com código de convite, mesmo
    // efeito da RPC entrar_com_codigo do app. Idempotente: quem já
    // é membro continua membro, sem duplicar nem trocar o papel.
    if (metodo === 'POST' && rota.join('/') === 'grupos/entrar') {
      const corpo = await req.json().catch(() => ({}));
      const codigo = String(corpo?.codigo ?? '').trim().toUpperCase();
      if (!codigo) return erro(400, 'Manda o código de convite 🙂');
      const nomeExibicao = String(corpo?.nome_exibicao ?? '').trim().slice(0, 60) || 'Eu';
      const { data: grupo } = await supabase
        .from('grupos')
        .select('id, nome, codigo_convite, created_at')
        .eq('codigo_convite', codigo)
        .maybeSingle();
      if (!grupo) return erro(404, 'Código não encontrado. Confere se digitou certinho 🙂');
      const { error: erroMembro } = await supabase
        .from('grupo_membros')
        .upsert(
          [{ grupo_id: grupo.id, usuario_id: usuarioId, papel: 'membro', nome_exibicao: nomeExibicao }],
          { onConflict: 'grupo_id,usuario_id', ignoreDuplicates: true },
        );
      if (erroMembro) throw erroMembro;
      return json({ grupo });
    }

    // GET /resumo
    if (metodo === 'GET' && rota.join('/') === 'resumo') {
      const hoje = hojeBRT();
      const { data: tarefas, error } = await queryVisiveis()
        .order('data', { ascending: true, nullsFirst: false })
        .order('hora', { ascending: true, nullsFirst: false });
      if (error) throw error;
      const lista = tarefas ?? [];
      const pendentes = lista.filter((t: any) => !t.feito_em);
      return json({
        hoje,
        prioridades: pendentes.filter((t: any) => t.prioridade).slice(0, 3),
        atrasadas: pendentes.filter((t: any) => t.data && t.data < hoje),
        de_hoje: pendentes.filter((t: any) => t.data === hoje),
        sem_data: pendentes.filter((t: any) => !t.data),
        feitas_hoje: lista.filter((t: any) =>
          t.feito_em && iso(new Date(new Date(t.feito_em).toLocaleString('en-US', { timeZone: TZ }))) === hoje),
        streak: calcularStreak(lista),
        grupos: meusGrupos.map(({ id, nome, recado }) => ({ id, nome, recado })),
      });
    }

    // GET /tarefas?quando=hoje|pendentes|todas&grupo=<id|nome|pessoais>
    if (metodo === 'GET' && rota.join('/') === 'tarefas') {
      const quando = url.searchParams.get('quando') ?? 'pendentes';
      const grupoRef = url.searchParams.get('grupo');
      let q = queryVisiveis()
        .order('data', { ascending: true, nullsFirst: false })
        .order('hora', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true });
      if (grupoRef !== null) {
        const g = resolverGrupo(grupoRef);
        if (g === undefined) return erro(404, `Grupo não encontrado (ou você não é membro): ${grupoRef}`);
        q = g === null ? q.is('grupo_id', null).eq('dono_id', usuarioId) : q.eq('grupo_id', g.id);
      }
      if (quando === 'hoje') q = q.is('feito_em', null).or(`data.is.null,data.lte.${hojeBRT()}`);
      else if (quando === 'pendentes') q = q.is('feito_em', null);
      else if (quando !== 'todas') return erro(400, 'quando deve ser: hoje, pendentes ou todas');
      const { data, error } = await q;
      if (error) throw error;
      return json({ tarefas: data ?? [] });
    }

    // POST /tarefas
    if (metodo === 'POST' && rota.join('/') === 'tarefas') {
      const corpo = await req.json().catch(() => null);
      if (!corpo?.titulo?.trim()) return erro(400, 'Falta o titulo da tarefa.');
      const g = resolverGrupo(corpo.grupo_id ?? corpo.grupo);
      if (g === undefined) return erro(404, 'Grupo não encontrado (ou você não é membro dele).');
      const recorrencia = corpo.recorrencia ?? 'nenhuma';
      if (!['nenhuma', 'diaria', 'dias_semana', 'semanal'].includes(recorrencia)) {
        return erro(400, 'recorrencia deve ser: nenhuma, diaria, dias_semana ou semanal');
      }
      if (corpo.data && !/^\d{4}-\d{2}-\d{2}$/.test(corpo.data)) {
        return erro(400, 'data deve ser YYYY-MM-DD (ou null pra sem data)');
      }
      const { data, error } = await supabase.from('tarefas').insert([{
        titulo: String(corpo.titulo).trim(),
        data: corpo.data ?? null,
        hora: corpo.hora ?? null,
        recorrencia,
        recorrencia_dias: corpo.recorrencia_dias ?? null,
        prioridade: !!corpo.prioridade,
        urgente: !!corpo.urgente,
        importante: !!corpo.importante,
        grupo_id: g?.id ?? null,
        dono_id: usuarioId,
      }]).select().single();
      if (error) throw error;
      return json({ tarefa: data }, 201);
    }

    // /tarefas/:id/(concluir|adiar|cutucar)
    if (rota[0] === 'tarefas' && rota.length === 3) {
      const [, id, acao] = rota;
      const tarefa = await tarefaVisivel(id);
      if (!tarefa) return erro(404, 'Tarefa não encontrada (ou fora dos seus grupos).');

      if (metodo === 'PATCH' && acao === 'concluir') {
        if (tarefa.feito_em) return json({ tarefa, proxima: null, aviso: 'Já estava feita 💛' });
        const { data: feita, error } = await supabase.from('tarefas')
          .update({ feito_em: new Date().toISOString(), prioridade: false, concluida_por: usuarioId })
          .eq('id', id).select().single();
        if (error) throw error;
        let proxima = null;
        const proximaData = proximaOcorrencia(tarefa);
        if (proximaData) {
          const { data } = await supabase.from('tarefas').insert([{
            titulo: tarefa.titulo, data: proximaData, hora: tarefa.hora,
            recorrencia: tarefa.recorrencia, recorrencia_dias: tarefa.recorrencia_dias,
            urgente: tarefa.urgente, importante: tarefa.importante,
            grupo_id: tarefa.grupo_id, dono_id: tarefa.dono_id,
          }]).select().single();
          proxima = data;
        }
        return json({ tarefa: feita, proxima });
      }

      if (metodo === 'POST' && acao === 'adiar') {
        const corpo = await req.json().catch(() => ({}));
        const destino = corpo?.destino ?? 'amanha';
        const hoje = hojeBRT();
        let data = tarefa.data, hora = tarefa.hora;
        if (destino === 'amanha') data = somarDias(hoje, 1);
        else if (destino === 'segunda') {
          const diff = ((8 - diaDaSemana(hoje)) % 7) || 7;
          data = somarDias(hoje, diff);
        } else if (destino === 'mais1h') {
          const base = tarefa.hora && tarefa.data === hoje
            ? new Date(`${hoje}T${String(tarefa.hora).slice(0, 5)}:00`)
            : agoraBRT();
          base.setHours(base.getHours() + 1, base.getMinutes(), 0, 0);
          data = iso(base);
          hora = `${String(base.getHours()).padStart(2, '0')}:${String(base.getMinutes()).padStart(2, '0')}:00`;
        } else return erro(400, 'destino deve ser: amanha, mais1h ou segunda');
        const { data: adiada, error } = await supabase.from('tarefas')
          .update({ data, hora, adiamentos: (tarefa.adiamentos ?? 0) + 1 })
          .eq('id', id).select().single();
        if (error) throw error;
        return json({ tarefa: adiada });
      }

      if (metodo === 'POST' && acao === 'cutucar') {
        if (!tarefa.grupo_id) return erro(400, 'Cutucada é só em tarefa de grupo.');
        if (tarefa.feito_em) return erro(400, 'Essa já foi feita 💛');
        const { data: ultima } = await supabase.from('cutucadas')
          .select('created_at').eq('tarefa_id', id).eq('de_id', usuarioId)
          .order('created_at', { ascending: false }).limit(1).maybeSingle();
        if (ultima && new Date(ultima.created_at).getTime() > Date.now() - 4 * 3600_000) {
          return erro(429, 'Calma 😄 Já cutucou essa tarefa há pouco — tenta de novo em algumas horas.');
        }
        const { data: colegas } = await supabase.from('grupo_membros')
          .select('usuario_id, nome_exibicao').eq('grupo_id', tarefa.grupo_id)
          .neq('usuario_id', usuarioId);
        if (!colegas?.length) return erro(400, 'Não tem mais ninguém no grupo pra cutucar.');
        const { data: criadas, error } = await supabase.from('cutucadas').insert(
          colegas.map((c: any) => ({
            tarefa_id: id, grupo_id: tarefa.grupo_id, de_id: usuarioId, para_id: c.usuario_id,
          })),
        ).select();
        if (error) throw error;
        return json({
          cutucadas: criadas,
          cutucou: colegas.map((c: any) => c.nome_exibicao),
          aviso: 'Cutucada registrada no app. Push sai quando a função enviar-push estiver publicada e o aparelho da pessoa tiver ativado.',
        }, 201);
      }
    }

    return erro(404, 'Rota não encontrada. Veja o README (API pro Muse) pros endpoints.');
  } catch (e) {
    console.error(e);
    return erro(500, 'Erro interno da API. Confere os logs da Edge Function.');
  }
});
