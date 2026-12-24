import { supabase } from './supabase';

/**
 * Foto OPCIONAL da tarefa (nunca obrigatória — decisão do Davi).
 * Comprime no cliente (máx. 1280px, JPEG ~0.82) antes de subir pro
 * bucket privado `fotos-tarefas`, caminho <usuario_id>/<tarefa_id>.jpg.
 * Leitura por URL assinada temporária; RLS do Storage decide quem vê
 * (dono da pasta ou membro do grupo da tarefa).
 */
export async function comprimirFoto(arquivo: File): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo).catch(() => null);
  if (!bitmap) return arquivo;
  const MAX = 1280;
  const escala = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
  if (escala === 1 && arquivo.size < 600_000) return arquivo;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  const ctx = canvas.getContext('2d');
  if (!ctx) return arquivo;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b ?? arquivo), 'image/jpeg', 0.82),
  );
}

export async function enviarFotoTarefa(tarefaId: string, arquivo: File): Promise<string> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error('Usuário não autenticado');
  const caminho = `${userData.user.id}/${tarefaId}.jpg`;
  const blob = await comprimirFoto(arquivo);
  const { error } = await supabase.storage
    .from('fotos-tarefas')
    .upload(caminho, blob, { contentType: blob.type || 'image/jpeg', upsert: true });
  if (error) throw error;
  const { error: erroTarefa } = await supabase
    .from('tarefas')
    .update({ foto_path: caminho })
    .eq('id', tarefaId);
  if (erroTarefa) throw erroTarefa;
  return caminho;
}

const cacheUrls = new Map<string, { url: string; expira: number }>();

export async function urlFotoTarefa(caminho: string): Promise<string | null> {
  const emCache = cacheUrls.get(caminho);
  if (emCache && emCache.expira > Date.now()) return emCache.url;
  const { data, error } = await supabase.storage
    .from('fotos-tarefas')
    .createSignedUrl(caminho, 60 * 60);
  if (error || !data) return null;
  cacheUrls.set(caminho, { url: data.signedUrl, expira: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}
