// Gera o par de chaves VAPID do Web Push. Rodar UMA vez:
//   npm run gerar:vapid
// - A PÚBLICA vai no front: VITE_VAPID_PUBLIC_KEY (Vercel + .env local).
// - A PRIVADA vai SÓ como secret da Edge Function no Supabase
//   (VAPID_PRIVATE_KEY) — nunca commitar, nunca colar no front.
// Trocar o par depois invalida as subscriptions existentes
// (todo mundo precisa reativar as notificações).
import { generateKeyPairSync } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pub = publicKey.export({ format: 'jwk' });
const priv = privateKey.export({ format: 'jwk' });
const b64url = (buf) => Buffer.from(buf).toString('base64url');
// Chave pública VAPID = ponto EC não comprimido (0x04 || x || y), base64url.
const ponto = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(pub.x, 'base64url'),
  Buffer.from(pub.y, 'base64url'),
]);

console.log('VAPID_PUBLIC_KEY (front, VITE_VAPID_PUBLIC_KEY):');
console.log(b64url(ponto));
console.log('\nVAPID_PRIVATE_KEY (SÓ secret da Edge Function no Supabase):');
console.log(priv.d);
console.log('\nTambém defina na função: VAPID_SUBJECT=mailto:seu-email@exemplo.com');
