---
type: adr
title: "ADR-001 — Hospedagem estática na Vercel"
description: "Decisão de publicar o scaffold como site estático e manter o servidor Bun no desenvolvimento e na execução local."
status: "superseded"
created: "2026-11-27"
updated: "2026-11-27"
---

# ADR-001 — Hospedagem estática na Vercel

> **Status:** substituído pelo [ADR-003](003-api-vercel-turso.md) após a introdução do CRUD e da persistência.

## Contexto

A primeira entrega precisa de uma página de homologação com baixa complexidade. Cadastro, persistência e manutenção serão implementados depois. O projeto usa Bun e TypeScript, mas ainda não possui API de negócio nem requisitos de backend.

## Decisão

Publicar `dist/` como site estático na Vercel.

- O desenvolvimento e a execução local usam `Bun.serve`.
- O build compila `src/client/main.ts` para JavaScript.
- HTML, CSS e demais ativos são copiados para `dist/`.
- A Vercel não executa o servidor Bun nesta etapa.
- `/api/health` é uma rota exclusiva do servidor local.

## Alternativas consideradas

### Adaptar o servidor Bun a uma função Vercel

Requer adaptação de runtime, entrega de arquivos e testes de deploy antes de existir uma necessidade real de API.

### Usar uma função Node separada

Introduziria um segundo runtime e uma camada de integração sem benefício para a página estática atual.

### Adiar a configuração de deploy

Atrasa a validação visual e técnica em um ambiente de homologação.

## Consequências

### Positivas

- Build e deploy simples.
- Menos superfície de falhas.
- Nenhuma variável de ambiente obrigatória.
- Validação rápida da interface.
- Base suficiente para o roadmap imediato.

### Negativas

- A API de saúde não está disponível na URL pública.
- Cadastro e persistência exigirão mudança de arquitetura.
- O servidor Bun não é validado em produção na Vercel.

## Revisão

Revisar esta decisão antes da implementação do cadastro. A nova solução deverá registrar runtime, hospedagem, autenticação, se houver, e estratégia de testes. A persistência já foi decidida no [ADR-002](002-persistencia-turso.md).
