---
type: guide
title: "Visão geral e escopo"
description: "Objetivos, público, limites e critérios da versão com CRUD, edição e lixeira."
status: "active"
created: "2026-11-27"
updated: "2026-12-18"
---

# Visão geral e escopo

## Problema

Prompts costumam ficar dispersos em documentos, mensagens e ferramentas diferentes. Sem um local organizado, torna-se difícil encontrar, manter e reutilizar esse conhecimento.

## Objetivo

Oferecer uma biblioteca aberta para cadastrar, consultar, editar e excluir prompts, com exclusão reversível e administração protegida.

## Entrega atual

1. Página inicial responsiva e acessível.
2. Temas claro e escuro.
3. Biblioteca pública com pesquisa semântica e paginação.
4. Cadastro de prompts com validação de duplicidade exata e semântica.
5. Tags automáticas geradas por DeepSeek V4.1 Flash 1017.
6. Visualização, cópia, edição e exclusão lógica de prompts.
7. Persistência no Turso.
8. Painel administrativo com lixeira, restauração, exclusão definitiva e alerta de exclusões públicas em massa.
9. Trilha de auditoria.
10. Interface montada com React 19 sobre o cliente TypeScript original.
11. Servidor Bun, API Vercel, build e testes.
12. Documentação OKF.

## Próximas entregas

Itens que saíram de "fora de escopo" e entram nas próximas etapas do [roadmap](05-roadmap.md):

- Importação e exportação do acervo, que também servem de base para o backup.
- Versionamento e histórico de versões do conteúdo.

## Fora de escopo

- Login e contas de usuários (exigiria ADR de autenticação e muda a proposta "sem login").
- Moderação automática por IA.
- Uso de modelos de IA além da busca, da checagem de duplicidade e das tags automáticas.

## Público

Qualquer visitante pode consultar, cadastrar, editar e excluir prompts logicamente. O administrador usa uma chave separada para revisar a lixeira e executar exclusões definitivas.

## Critérios de sucesso

- `bun install` conclui sem erro.
- `bun run dev` serve a página em `http://localhost:3000`.
- `bun run typecheck` não aponta erros.
- `bun test` aprova todos os testes.
- `bun run build` gera os clientes e o front-end em `dist/`.
- `bun run scripts/check-docs.ts` valida frontmatter e links da documentação.
- A migration pode ser aplicada no Turso.
- O fluxo de cadastro, edição, soft delete, restauração e exclusão definitiva funciona.
- A API e o front-end são publicados juntos na Vercel.

## Limite importante

A exclusão pública é intencionalmente aberta. Isso permite que qualquer visitante apague um prompt logicamente. A lixeira reduz o risco de perda definitiva e o rate limit por IP reduz a velocidade de abuso, mas não o impede; moderação e alertas de exclusão em massa continuam como recomendações.
