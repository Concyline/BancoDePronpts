---
type: guide
title: "Arquitetura e organização"
description: "Componentes, API, persistência e fluxo de execução do Banco de Prompts."
status: "active"
created: "2026-11-27"
updated: "2026-12-20"
---

# Arquitetura e organização

## Visão geral

O projeto separa quatro responsabilidades:

- **Interface pública:** HTML e CSS em `public/`.
- **Cliente:** biblioteca, cadastro e painel em TypeScript, montados com React 19.
- **API:** rotas públicas e administrativas em `src/api.ts`.
- **Persistência:** repositório Turso em `src/prompts/turso.ts`.

Não há ORM. O cliente é compilado para um JavaScript por página. A interface está em transição para React: `main.tsx` e `admin.tsx` montam o markup da página em `#root` e chamam `initMain()` e `initAdmin()`, que continuam em `main-legacy.ts` e `admin-legacy.ts`. A decisão está no [ADR-009](decisoes/009-react-camada-de-interface.md).

## Fluxo em desenvolvimento

```text
Navegador
  → Bun em :3000
    → / ou /admin       → HTML público
    → /main.js          → bundle de src/client/main.tsx (+ main-legacy.ts)
    → /admin.js         → bundle de src/client/admin.tsx (+ admin-legacy.ts)
    → /api/*            → createApiHandler
    → Turso             → libSQL
```

O Bun agrupa os imports do cliente em desenvolvimento e produção. O mesmo roteador de API é usado no servidor local e na Vercel.

## Fluxo em produção

```text
scripts/build.ts
  → limpa dist/
  → copia public/ para dist/
  → compila main.tsx e admin.tsx

Vercel
  → dist/                 → front-end estático
  → api/index.ts          → função Node.js
  → src/api.ts            → rotas compartilhadas
  → Turso                 → dados
```

A configuração está no [ADR-003](decisoes/003-api-vercel-turso.md).

## Rotas públicas

| Método | Rota | Finalidade |
| --- | --- | --- |
| GET | `/api/prompts` | Listar prompts ativos com busca (`q`), filtros (`category`, `tag`) e cursor |
| GET | `/api/prompts/summary` | Totais públicos do acervo |
| GET | `/api/prompts/facets` | Categorias (até 50) e tags (até 30) do acervo ativo, com contagem, para os filtros |
| POST | `/api/prompts/search` | Pesquisa semântica com Jev e percentuais de aproximação |
| POST | `/api/prompts/check-duplicate` | Verificar duplicidade exata e semântica |
| POST | `/api/prompts` | Cadastrar prompt após validação |
| GET | `/api/prompts/:id` | Consultar prompt ativo |
| PATCH | `/api/prompts/:id` | Editar prompt ativo com checagem de duplicidade; a versão anterior vai para o histórico |
| GET | `/api/prompts/:id/versions` | Listar as versões anteriores (mais recente primeiro) |
| GET | `/api/prompts/:id/versions/:version` | Ver o conteúdo completo de uma versão |
| POST | `/api/prompts/:id/versions/:version/restore` | Restaurar uma versão; conta como edição (rate limit e auditoria) |
| DELETE | `/api/prompts/:id` | Soft delete |
| GET | `/api/health` | Saúde da API |

## Rotas administrativas

Todas exigem `Authorization: Bearer <ADMIN_KEY>`.

| Método | Rota | Finalidade |
| --- | --- | --- |
| GET | `/api/admin/summary` | Totais e última atividade |
| GET | `/api/admin/prompts?status=` | Listar ativos, lixeira ou todos |
| POST | `/api/admin/prompts/:id/restore` | Restaurar prompt |
| DELETE | `/api/admin/prompts/:id` | Exclusão definitiva |
| GET | `/api/admin/audit` | Trilha de auditoria |
| GET | `/api/admin/export` | Exportar o acervo em JSON ou Markdown (`format`, `status`) |
| POST | `/api/admin/import` | Importar um arquivo JSON exportado; `?dryRun=true` só valida ([guia](14-importacao-exportacao.md)) |
| GET | `/api/admin/alerts` | Alerta de exclusões públicas em massa: 10 ou mais na última hora, ainda na lixeira |
| POST | `/api/admin/alerts/mass-deletion/restore` | Restaurar em lote (até 100) os prompts dessas exclusões, com auditoria de cada restauração |

A exclusão definitiva só é aceita se o prompt já estiver na lixeira.

## Rota operacional

| Método | Rota | Finalidade |
| --- | --- | --- |
| GET | `/api/cron/purge-trash` | Apagar itens da lixeira vencidos; exige `Authorization: Bearer <CRON_SECRET>` |

## Interface

### Biblioteca pública

`public/index.html`, `src/client/main.tsx` (markup) e `src/client/main-legacy.ts` (comportamento) concentram:

- Busca semântica com Jev e fallback textual, com percentual de aproximação e barra de relevância nos resultados aprovados pelo Jev.
- Listagem paginada por cursor com deduplicação por ID no cliente.
- Filtros por categoria e por tag, preenchidos por `/api/prompts/facets` e combináveis com a busca textual e a pesquisa semântica.
- Cadastro com validação.
- Edição de prompts ativos em modal, com checagem de duplicidade.
- Histórico de versões em modal, com prévia do conteúdo e restauração.
- Tags automáticas geradas por DeepSeek.
- Cópia do conteúdo.
- Soft delete com confirmação.
- Estados de carregamento, vazio e erro.
- Tema claro/escuro e navegação responsiva.

### Painel administrativo

`public/admin.html`, `public/admin.css`, `src/client/admin.tsx` (markup) e `src/client/admin-legacy.ts` (comportamento) concentram:

- Autenticação por chave administrativa.
- Chave preservada apenas no `sessionStorage`.
- Lixeira e lista de ativos.
- Restauração.
- Exclusão definitiva com modal customizado e confirmação textual.
- Indicadores e auditoria recente.
- Alerta de exclusões públicas em massa, com restauração em lote após confirmação.
- Importação com prévia e exportação em JSON ou Markdown.

Os dados renderizados usam `textContent`, evitando injeção de HTML. O `dangerouslySetInnerHTML` dos componentes React recebe apenas o markup fixo da página, nunca dados do usuário.

## Persistência

O schema está em `migrations/001_create_prompts.sql`. A tabela `prompts` usa `deleted_at` para soft delete. A tabela `prompt_audit` registra cadastro, exclusão lógica, restauração e exclusão definitiva, inclusive por retenção automática. A tabela `prompt_versions` (migration `005`) guarda o estado anterior de cada prompt a cada edição, até 50 versões por prompt.

O repositório usa SQL parametrizado. A credencial do Turso nunca chega ao navegador.

A edição preserva ID e data de criação, atualiza a impressão digital, regenera tags e registra auditoria. A validação de duplicidade exclui o próprio prompt da comparação. O fluxo está detalhado no [guia de duplicidade](09-validacao-duplicidade.md). As tags são geradas por DeepSeek V4.1 Flash 1017 conforme o [guia de tags](10-tags-automaticas.md).

## Segurança aplicada

- Validação de título, descrição, conteúdo, categoria e tags.
- Limite de corpo JSON e de paginação.
- Comparação da chave administrativa com `timingSafeEqual`.
- Respostas administrativas sem cache.
- Credenciais apenas em variáveis de ambiente.
- A edição na biblioteca é pública e registrada na auditoria.
- Exclusão definitiva restrita a administradores.
- Expurgo automático protegido por `CRON_SECRET`.
- Confirmação adicional na interface para exclusão permanente.
- Cabeçalhos de segurança no front-end.
- Rate limit por IP no cadastro, edição, exclusão pública, checagem de duplicidade e pesquisa, com resposta `429` e `Retry-After` ([ADR-010](decisoes/010-rate-limit-turso.md)).

## Limites conhecidos

- Exclusão pública é irrestrita por ID, conforme decisão do produto.
- Não há autenticação de usuários.
- O rate limit é por IP: redes que compartilham IP dividem o mesmo limite, e quem troca de IP consegue contorná-lo.
- A proteção de deployment da Vercel foi desativada; o acesso público está liberado.

## Evolução previsível

Moderação e versionamento devem ser avaliados antes de ampliar o uso público.
