---
type: adr
title: "ADR-009 — React como camada de interface"
description: "Registra a entrada do React 19 no cliente e a transição a partir do código TypeScript original."
status: "accepted"
created: "2026-12-16"
updated: "2026-12-16"
---

# ADR-009 — React como camada de interface

## Contexto

O cliente nasceu em TypeScript sem framework de UI: o HTML ficava em `public/` e `src/client/main.ts` e `src/client/admin.ts` manipulavam o DOM. O [ADR-001](001-hospedagem-estatica.md) descreve esse formato. O projeto passou a usar React 19 e a documentação precisa registrar o estado real.

Este ADR documenta uma mudança já presente no código. Ele não altera runtime, banco, hospedagem nem autenticação.

## Decisão

- Usar `react` e `react-dom` 19 como camada de montagem da interface.
- `public/index.html` e `public/admin.html` têm apenas `<div id="root">` e carregam `/main.js` e `/admin.js`.
- `src/client/main.tsx` e `src/client/admin.tsx` renderizam o markup fixo da página e, no `useEffect`, chamam `initMain()` e `initAdmin()`.
- O comportamento continua em `main-legacy.ts`, `admin-legacy.ts` e `shared.ts` até ser migrado para componentes.
- O Bun empacota as entradas `.tsx` no build (`scripts/build.ts`) e no servidor de desenvolvimento (`bundleClient` em `src/server.ts`).

## Consequências

- O build e a hospedagem estática do ADR-001 continuam válidos; muda só o que gera `main.js` e `admin.js`.
- `dangerouslySetInnerHTML` recebe apenas markup fixo. Dados do usuário continuam sendo renderizados com `textContent` pelo código legado.
- Como o código legado acessa o DOM por seletores, os IDs e classes do markup em `main.tsx` e `admin.tsx` não podem mudar sem ajustar o legado.
- O `StrictMode` executa efeitos duas vezes em desenvolvimento; `initMain()` e `initAdmin()` se protegem com as marcas `window.__mainInit` e `window.__adminInit` para não registrar eventos em dobro.
- A migração para componentes React pode ser feita aos poucos, tela por tela.

## Revisão

Revisar quando o código legado for totalmente migrado para componentes ou se a interface precisar de renderização no servidor.
