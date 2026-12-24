# Hoje Vai 💛 (ex-FinDesk)

> **Hoje Vai** — sem deixar pra depois: um dia de cada vez, juntos. Logo: caderneta de capa em degradê rosa→âmbar, argolas no topo e check na página (fonte em `public/logo.svg`), splash animada na abertura.

App simples anti-procrastinação, nasceu pro casal (Davi + Laryssa) e hoje
tem **grupos estilo MyDinDin**: capturar rápido, ver o dia, manter a
rotina — tarefas pessoais só tuas, tarefas de grupo só dos membros.
Sem virar sistema de trabalho.

> Nasceu como **FinDesk**, lembretes operacionais pra clínica. Ficou completo
> demais e não foi usado. Na branch `refactor-rotina` (24/12/2026) foi
> enxugado radicalmente: fora pacientes/médicos/relatórios/calendário,
> dentro 3 telas e uma tabela só. O schema antigo está preservado em
> `database/schema-legado-clinica.sql`.

## As telas

- **Hoje** — prioridades (máx. 3, estrela), atrasadas, tarefas de hoje e sem
  data; check em 1 toque (optimistic update), adiar com um toque
  (+1h / amanhã / segunda, com contador de adiamentos), captura rápida
  no topo com **texto natural** ("academia amanhã 7h" — mostra o que
  entendeu antes de salvar), **streak** 🔥 de dias seguidos, avisos de
  **cutucada** 👀 e mural do grupo ao filtrar por ele.
  Filtros: todas / só minhas / cada grupo. Tarefa de grupo leva selo
  com o nome do grupo (e de quem criou), botão de cutucar os outros
  membros (anti-spam: 1 por tarefa a cada 4h) e, ao concluir, os
  outros podem reagir ❤️. **Foto na tarefa é opcional** (câmera no
  item; miniatura na lista, toque amplia) — nunca obrigatória.
- **Capturar** — 1 campo + chips (hoje / amanhã / em 1 semana / sem data),
  hora opcional, recorrência (todo dia / dias da semana / toda semana),
  destino (**só minha** ou um grupo), toggles opcionais urgente/importante.
  Regra de ouro: capturar em <5s, sem categoria obrigatória.
- **Rotina** — visão da semana (7 dias) + recorrentes ativas; vista
  **Eisenhower** opcional (Fazer agora / Planejar / Delegar / Evitar) e
  **modelos de rotina**: salva as pendentes de hoje como modelo
  (pessoal ou de grupo) e aplica pra hoje/amanhã com um toque.
- **Grupos** — criar grupo (gera código de convite de 8 caracteres),
  entrar com código, ver membros, copiar/trocar o código, sair,
  remover membro e excluir grupo (dono). Cada grupo tem um
  **muralzinho**: recado fixo editável por qualquer membro.

Ao concluir uma tarefa recorrente, a próxima ocorrência é criada sozinha.

## Modelo

Supabase: `tarefas` (título, data/hora opcionais, recorrência simples,
prioridade top 3, urgente/importante, `dono_id`, `feito_em` e
`grupo_id`), `grupos` (nome, dono, `codigo_convite`) e `grupo_membros`
(papel dono/membro, nome de exibição).

Privacidade (RLS): tarefa pessoal (`grupo_id` null) só o dono vê/edita;
tarefa de grupo só membros daquele grupo veem/editam; excluir tarefa,
quem criou ou o dono do grupo. Ninguém lista grupos alheios: entrar é
só pelo código, via RPC `entrar_com_codigo` (security definer), e
criar grupo é via RPC `criar_grupo` — sem insert direto nas tabelas de
grupo, então ninguém se promove a dono. Dono pode remover membro,
trocar o código e excluir o grupo (apaga as tarefas dele junto);
membro pode sair quando quiser. O antigo campo `compartilhada`
("nossa", visível pra qualquer conta) foi removido na migração.

## Stack

Vite + React 19 + TypeScript + Tailwind · React Query persistido (offline
reading) · Supabase (Auth + Postgres + RLS) · PWA (manifest + service worker
básico, instalável no celular).

## Como rodar localmente

1. `npm install`
2. Crie um projeto no [Supabase](https://supabase.com) (ou use um existente)
   e aplique `database/schema.sql` no SQL Editor (instalação do zero).
   Banco que já tinha a `tarefas` antiga: aplique
   `database/schema-grupos.sql` (migração; o editor pede confirmação de
   operação destrutiva por causa do `drop column compartilhada` — é
   esperado). `database/seed.sql` é opcional (exemplos).
3. Crie as contas (Authentication → Users, ou pela tela de cadastro do app).
   Um cria o grupo na aba Grupos e manda o código; o outro entra com ele.
4. Copie `.env.example` pra `.env` e preencha `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_ANON_KEY` (Project Settings → API).
5. `npm run dev` e abra o endereço que o Vite mostrar.

Sem `.env`, o app compila e abre, mas login/tarefas não funcionam
(URL placeholder em `src/lib/supabase.ts`).

## PWA (instalar no celular)

O Hoje Vai é instalável: manifest completo (ícones 192/512/maskable,
shortcuts pra Hoje/Capturar, screenshot), service worker com shell
offline e banner "Instalar app" dentro do próprio app (dispensável,
lembra a dispensa por 14 dias).

- **Android (Chrome):** abrir o site → banner "Instalar app" (ou menu
  ⋮ → "Instalar app" / "Adicionar à tela inicial").
- **iPhone (Safari):** Compartilhar → "Adicionar à Tela de Início".
  Abre em tela cheia, com ícone e nome certos.

Offline: o app abre e mostra o que já estava carregado, com aviso de
"sem internet" — salvar tarefa precisa de conexão (dados no Supabase).
Atualização: versão nova entra sozinha (o SW troca e a página
recarrega uma vez); HTML é network-first, então não fica preso em
versão velha.

## Push e Fase 2 (24/12/2026)

Aprovado pelo Davi: "pode aplicar tudo — a foto não precisa ser
obrigatória". Implementado: Web Push, cutucada, streak, adiar com
contador, captura natural em PT-BR (parser próprio, testes em
`npm run test:captura`), modelos de rotina, foto opcional
(bucket privado `fotos-tarefas`, compressão no cliente, policies por
dono/grupo), mural do grupo e reação ❤️ ao concluir.

### Ordem pra ligar tudo

1. **Banco:** colar `database/schema-fase2.sql` inteiro no SQL Editor
   do projeto Findesk e rodar. É idempotente e **sem drops** — não
   deve pedir confirmação destrutiva. Cria tabelas
   (`push_subscriptions`, `push_avisos`, `cutucadas`, `reacoes`,
   `modelos`, `modelo_itens`), colunas novas, RPCs (`cutucar`,
   `atualizar_recado`), RLS e o bucket privado de fotos.
2. **Chaves VAPID:** rodar `npm run gerar:vapid` uma vez. A pública
   vai em `VITE_VAPID_PUBLIC_KEY` (Vercel + `.env` local); a privada
   vai **só** como secret da Edge Function — nunca no repo/front.
3. **Edge Function:** publicar `supabase/functions/enviar-push/`
   (`supabase functions deploy enviar-push` ou colar no painel) e
   definir os secrets `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
   `VAPID_SUBJECT` (`mailto:...`) e `PUSH_CRON_SECRET` (aleatório).
4. **Cron:** seguir `supabase/cron.sql` (pg_cron + pg_net): lembretes
   a cada minuto e resumo às 07:00 BRT (10:00 UTC), mandando o
   header `x-cron-secret`.
5. **Deploy do front** com `VITE_VAPID_PUBLIC_KEY` — aí cada aparelho
   ativa em Configurações (ou no card da tela Hoje). No iPhone, push
   só com o app instalado na tela de início.

Sem os passos 2–4, o app funciona igual: cutucada/reação aparecem
dentro do app e o lembrete local (app aberto) continua valendo.
