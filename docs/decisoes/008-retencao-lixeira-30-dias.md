---
type: adr
title: "ADR-008 — Retenção da lixeira por 30 dias"
description: "Define o prazo e a execução automática da exclusão definitiva de prompts na lixeira."
status: "accepted"
created: "2026-12-01"
updated: "2026-12-01"
---

# ADR-008 — Retenção da lixeira por 30 dias

## Contexto

O soft delete mantém prompts recuperáveis, mas sem prazo a lixeira acumula registros indefinidamente.

## Decisão

- Manter cada prompt na lixeira por 30 dias a partir de `deleted_at`.
- Executar diariamente, às 03:00 UTC, o endpoint `/api/cron/purge-trash`.
- Apagar até 100 prompts vencidos por execução; registros antigos já vencidos também entram na limpeza.
- Proteger o endpoint com `CRON_SECRET`.
- Remover a impressão digital junto com o prompt e preservar a auditoria do expurgo.

## Consequências

- A restauração é possível durante os 30 dias, mas não após o expurgo.
- A exclusão pode ocorrer até a próxima execução diária após o prazo.
- A Vercel precisa ter `CRON_SECRET` configurado no ambiente Production.
- Se houver mais de 100 itens vencidos, os demais serão removidos nas próximas execuções.
