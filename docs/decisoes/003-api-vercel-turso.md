---
type: adr
title: "ADR-003 — API na Vercel com persistência Turso"
description: "Decisão de manter o front-end estático e publicar uma função Vercel para o CRUD e o painel administrativo."
status: "accepted"
created: "2026-11-27"
updated: "2026-11-27"
---

# ADR-003 — API na Vercel com persistência Turso

## Contexto

O projeto deixou de ser apenas um scaffold. Agora precisa cadastrar, listar e excluir prompts, manter uma lixeira e oferecer um painel administrativo. Um site estático não consegue executar essas operações nem acessar o Turso com segurança.

## Decisão

Manter o front-end estático e adicionar uma função Vercel com API Web Standard.

- `dist/` continua sendo o diretório do front-end.
- `api/index.ts` concentra as rotas de API.
- `vercel.json` encaminha `/api/*` para a função compartilhada.
- A função usa Node.js e TypeScript.
- O servidor Bun usa o mesmo roteador durante desenvolvimento e produção local.
- O Turso é acessado somente no servidor.
- `ADMIN_KEY` protege as rotas administrativas.
- Exclusões públicas usam soft delete.
- A auditoria é registrada no banco.

Esta decisão substitui o [ADR-001](001-hospedagem-estatica.md) para a hospedagem atual.

## Alternativas consideradas

### Executar o servidor Bun como função Vercel

Exigiria adaptação de runtime e entrega de arquivos. A função Web Standard compartilhada atende ao projeto com menor superfície.

### Criar uma função por rota

Aumentaria o número de funções e dificultaria o compartilhamento de instâncias. O roteador ficou centralizado em `src/api.ts`.

### Acessar o Turso diretamente no navegador

Exporia a credencial e eliminaria a validação central. Foi descartada.

## Consequências

### Positivas

- Front-end e API no mesmo projeto.
- Mesmo roteador no Bun e na Vercel.
- Credenciais preservadas no servidor.
- Exclusões reversíveis e auditoria.
- Build estático continua simples.

### Negativas

- A Vercel precisa executar uma função, não apenas hospedar arquivos.
- `TURSO_AUTH_TOKEN` e `ADMIN_KEY` devem ser configurados no deploy.
- A proteção de deployment deve ser desativada para acesso público real.
- Exclusões públicas continuam sujeitas a abuso e exigem limites de requisição.

## Revisão

Revisar quando houver autenticação de usuários, edição de prompts, crescimento do acervo ou necessidade de operações transacionais mais complexas.
