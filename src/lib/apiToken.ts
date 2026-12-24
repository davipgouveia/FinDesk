import { supabase } from './supabase';

/**
 * Token pessoal da API pro Muse (estilo MyDinDin).
 * O token (hv_...) é gerado no aparelho, mostrado UMA única vez e
 * nunca salvo: pro banco vai só o SHA-256 (tabela api_tokens).
 * A Edge Function supabase/functions/api confere o hash.
 */

export interface ApiToken {
  id: string;
  nome: string;
  ultimo_uso: string | null;
  revogado_em: string | null;
  criado_em: string;
}

async function sha256Hex(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function gerarTokenBruto(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const base64url = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `hv_${base64url}`;
}

export async function listarTokens(): Promise<ApiToken[]> {
  const { data, error } = await supabase
    .from('api_tokens')
    .select('id, nome, ultimo_uso, revogado_em, criado_em')
    .order('criado_em', { ascending: false });
  if (error) throw error;
  return (data ?? []) as ApiToken[];
}

/** Gera um token novo e devolve o valor em claro — mostrar uma vez e nunca mais. */
export async function gerarToken(nome = 'Muse'): Promise<string> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error('Usuário não autenticado');
  const token = gerarTokenBruto();
  const { error } = await supabase.from('api_tokens').insert([{
    usuario_id: userData.user.id,
    nome: nome.trim() || 'Muse',
    token_hash: await sha256Hex(token),
  }]);
  if (error) throw error;
  return token;
}

export async function revogarToken(id: string): Promise<void> {
  const { error } = await supabase
    .from('api_tokens')
    .update({ revogado_em: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}
