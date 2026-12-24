// Testes do parser de captura natural (node --experimental-strip-types).
// Rodar: npm run test:captura
import assert from 'node:assert';
import { interpretarCaptura } from '../src/lib/capturaNatural.ts';

// Quarta-feira, 24/12/2026 (base fixa pros testes serem estáveis).
const base = new Date(2026, 11, 24, 10, 0, 0);
const casos = [
  ['academia amanhã 7h', { titulo: 'academia', data: '2026-12-25', hora: '07:00', recorrencia: 'nenhuma' }],
  ['pagar conta sexta', { titulo: 'pagar conta', data: '2026-12-25', hora: null, recorrencia: 'nenhuma' }],
  ['remédio todo dia 8h', { titulo: 'remédio', data: '2026-12-24', hora: '08:00', recorrencia: 'diaria' }],
  ['reunião segunda 14h30', { titulo: 'reunião', data: '2026-12-28', hora: '14:30', recorrencia: 'nenhuma' }],
  ['regar plantas seg qua sex', { titulo: 'regar plantas', data: '2026-12-25', recorrencia: 'dias_semana', recorrencia_dias: [1, 3, 5] }],
  ['dentista 25/12 10h', { titulo: 'dentista', data: '2026-12-25', hora: '10:00' }],
  ['comprar leite', { titulo: 'comprar leite', data: null, hora: null, recorrencia: 'nenhuma', resumo: null }],
  ['treino toda terça 19h', { titulo: 'treino', data: '2026-12-29', hora: '19:00', recorrencia: 'dias_semana', recorrencia_dias: [2] }],
  ['ligar pra mãe hoje às 20', { titulo: 'ligar pra mãe', data: '2026-12-24', hora: '20:00' }],
  ['acordar 6 da manhã todo dia', { titulo: 'acordar', hora: '06:00', recorrencia: 'diaria' }],
  ['jantar sábado 8 da noite', { titulo: 'jantar', data: '2026-12-26', hora: '20:00' }],
  ['revisar orçamento semana que vem', { titulo: 'revisar orçamento', data: '2026-12-31' }],
];

let falhas = 0;
for (const [entrada, esperado] of casos) {
  const r = interpretarCaptura(entrada, base);
  for (const [campo, valor] of Object.entries(esperado)) {
    try {
      assert.deepStrictEqual(r[campo], valor);
    } catch {
      falhas++;
      console.error(`✗ "${entrada}" → ${campo}: esperado ${JSON.stringify(valor)}, veio ${JSON.stringify(r[campo])} (resumo: ${r.resumo})`);
    }
  }
}
if (falhas) { console.error(`${falhas} falha(s)`); process.exit(1); }
console.log(`✓ ${casos.length} casos de captura natural OK`);
