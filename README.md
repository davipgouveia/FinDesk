# Feito a Dois 💛 (ex-FinDesk)

> **Feito a Dois** — porque a graça é essa: tirar da lista, juntos. Logo: caderneta de capa em degradê rosa→âmbar, argolas no topo e check na página (fonte em `public/logo.svg`), splash animada na abertura.

App simples anti-procrastinação pra duas pessoas (Davi + Laryssa): capturar
rápido, ver o dia, manter a rotina — sem virar sistema de trabalho.

> Nasceu como **FinDesk**, lembretes operacionais pra clínica. Ficou completo
> demais e não foi usado. Na branch `refactor-rotina` (24/12/2026) foi
> enxugado radicalmente: fora pacientes/médicos/relatórios/calendário,
> dentro 3 telas e uma tabela só. O schema antigo está preservado em
> `database/schema-legado-clinica.sql`.

## As 3 telas

- **Hoje** — prioridades (máx. 3, estrela), atrasadas, tarefas de hoje e sem
  data; check em 1 toque (optimistic update), adiar pra amanhã, captura
  rápida no topo (1 campo + Enter = hoje). Filtros: todas / minhas / nossas.
- **Capturar** — 1 campo + chips (hoje / amanhã / em 1 semana / sem data),
  hora opcional, recorrência (todo dia / dias da semana / toda semana),
  toggles opcionais: **nossa** (dos dois), urgente, importante.
  Regra de ouro: capturar em <5s, sem categoria obrigatória.
- **Rotina** — visão da semana (7 dias) + recorrentes ativas; vista
  **Eisenhower** opcional (Fazer agora / Planejar / Delegar / Evitar).

Ao concluir uma tarefa recorrente, a próxima ocorrência é criada sozinha.

## Modelo

Tabela única `tarefas` no Supabase: título, data/hora opcionais, regra de
recorrência simples, prioridade (top 3), urgente/importante (Eisenhower),
`compartilhada` (tarefa "nossa") e `dono_id`, `feito_em`.
RLS: cada um vê/edita as próprias + as compartilhadas; excluir, só o dono.

## Stack

Vite + React 19 + TypeScript + Tailwind · React Query persistido (offline
reading) · Supabase (Auth + Postgres + RLS) · PWA (manifest + service worker
básico, instalável no celular).

## Como rodar localmente

1. `npm install`
2. Crie um projeto no [Supabase](https://supabase.com) (ou use um existente)
   e aplique `database/schema.sql` no SQL Editor. `database/seed.sql` é
   opcional (exemplos).
3. Crie as duas contas (Authentication → Users, ou pela tela de cadastro do app).
4. Copie `.env.example` pra `.env` e preencha `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_ANON_KEY` (Project Settings → API).
5. `npm run dev` e abra o endereço que o Vite mostrar.

Sem `.env`, o app compila e abre, mas login/tarefas não funcionam
(URL placeholder em `src/lib/supabase.ts`).

## Lembretes e o que falta (Fase 2)

Hoje o lembrete é **local**: com o app aberto/instalado e permissão de
notificação ativada (Configurações), avisa na hora marcada das tarefas.

**TODO — Web Push de verdade** (app fechado): gerar chaves VAPID, guardar a
subscription de cada aparelho numa tabela `push_subscriptions`, e uma Edge
Function no Supabase + cron (pg_cron) disparando: resumo da manhã
("hoje tu tem 3 coisas") e lembrete na hora marcada. Não foi feito nesta
refatoração porque exige chaves/infra que precisam ser validadas no projeto
Supabase real.

Outras ideias só se o uso pedir: templates de rotina (manhã/noite), revisão
de domingo, streak simples. Nada de gamificação pesada.
