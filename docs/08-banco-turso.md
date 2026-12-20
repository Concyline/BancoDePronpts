---
type: guide
title: "Banco Turso e migrations"
description: "Schema, migrations, edição, exclusão lógica e retenção dos prompts."
status: "active"
created: "2026-11-27"
updated: "2026-12-20"
---

# Banco Turso e migrations

## Configuração

| Variável | Finalidade |
| --- | --- |
| `TURSO_DATABASE_URL` | Endpoint libSQL do banco |
| `TURSO_AUTH_TOKEN` | Credencial obrigatória no Turso remoto |
| `ADMIN_KEY` | Chave do painel e das rotas administrativas |
| `CRON_SECRET` | Segredo para autorizar o expurgo automático da lixeira |

O endpoint configurado é:

```text
libsql://banco-de-prompts-concyline.aws-sa-east-1.turso.io
```

Nenhum token deve ser versionado ou exposto ao navegador.

## Migration

O arquivo `migrations/001_create_prompts.sql` cria:

- Tabela `prompts`.
- Índices para atividade, categoria e ordenação.
- Tabela `prompt_audit`.
- Índices da trilha de auditoria.

A migration `002_add_prompt_fingerprints.sql` adiciona a tabela de impressões digitais usada na validação exata de duplicidade.

A migration `003_expand_prompt_audit_for_edits.sql` preserva o histórico e amplia os valores de ação e autor para registrar edições públicas e expurgos automáticos.

A migration `004_create_rate_limits.sql` cria a tabela `rate_limits`, com os contadores do rate limit por janela fixa. A chave combina a ação e o hash SHA-256 do IP; o IP em texto puro não é gravado. O cron diário apaga contadores com mais de 24 horas. Detalhes no [ADR-010](decisoes/010-rate-limit-turso.md).

A migration `005_create_prompt_versions.sql` cria a tabela `prompt_versions`, usada pelo histórico de versões.

Para aplicar no Turso remoto:

```powershell
bun run db:migrate
```

Para testar em um arquivo local:

```powershell
$env:TURSO_DATABASE_URL = "file:local.db"
bun run db:migrate
```

As migrations usam `CREATE TABLE IF NOT EXISTS` e podem ser reaplicadas sem duplicar estruturas. Alterações futuras devem usar um novo arquivo numerado; não edite uma migration já aplicada em produção.

Prompts criados antes da migration `002` precisam de backfill:

```powershell
bun run db:backfill
```

## Modelo

| Campo | Tipo | Observação |
| --- | --- | --- |
| `id` | `TEXT` | UUID gerado pela aplicação |
| `title` | `TEXT` | Obrigatório, até 120 caracteres |
| `description` | `TEXT` | Opcional, até 280 caracteres |
| `content` | `TEXT` | Obrigatório, até 20 mil caracteres |
| `category` | `TEXT` | Obrigatória, até 40 caracteres |
| `tags` | `TEXT` | Array JSON com até 8 tags |
| `created_at` | `INTEGER` | Timestamp em milissegundos |
| `updated_at` | `INTEGER` | Última alteração |
| `deleted_at` | `INTEGER NULL` | `NULL` significa ativo |

## Histórico de versões

A cada edição (`PATCH /api/prompts/:id` ou restauração de versão), o repositório grava o estado **anterior** do prompt em `prompt_versions`, na mesma transação da edição:

- `version` é sequencial por prompt (1, 2, 3…); a versão atual continua só em `prompts`.
- `created_at` é quando aquela versão passou a valer e `replaced_at` é quando foi substituída.
- São mantidas as 50 versões mais recentes por prompt; as mais antigas são descartadas.
- Restaurar uma versão é uma edição pública: guarda a versão atual no histórico, passa pela checagem exata de duplicidade (sem Jev), conta no rate limit de edição e registra `update` na auditoria com `restoredVersion`. As tags da versão são reaproveitadas, sem chamar o DeepSeek.
- A exclusão definitiva e o expurgo da lixeira apagam também as versões do prompt.
- Prompts editados antes da migration `005` não têm histórico das edições antigas.

## Soft delete

A exclusão pública executa:

```sql
UPDATE prompts
SET deleted_at = ?, updated_at = ?
WHERE id = ? AND deleted_at IS NULL;
```

Enquanto `deleted_at` estiver preenchido:

- O prompt não aparece na biblioteca pública.
- A consulta pública por ID retorna `404`.
- O prompt aparece na lixeira administrativa.
- A restauração volta a limpar `deleted_at`.

A exclusão é idempotente: repetir a operação não cria outra auditoria nem altera a data original.

## Exclusão definitiva

A rota administrativa só aceita prompts que já estejam na lixeira. A operação remove o registro e preserva uma entrada de auditoria com título e categoria.

## Retenção automática da lixeira

Após o deploy e a configuração de `CRON_SECRET`, um cron da Vercel roda diariamente às 03:00 UTC. Prompts permanecem restauráveis por 30 dias a partir de `deleted_at`; cada execução remove até 100 itens vencidos, inclusive os que já estavam na lixeira quando a rotina foi ativada. Itens restantes são processados na execução seguinte. O painel administrativo exibe a data prevista do expurgo em cada cartão da lixeira.

O endpoint `/api/cron/purge-trash` exige `Authorization: Bearer <CRON_SECRET>`. O expurgo remove o prompt e sua impressão digital, mas mantém a auditoria com o motivo `retention_expired` e autor `system`. Depois da exclusão, a restauração não é mais possível.

## Auditoria

A tabela `prompt_audit` registra:

- `create`
- `update`
- `soft_delete`
- `restore`
- `permanent_delete`

Cada registro informa autor (`public`, `admin` ou `system`), data e detalhes. A exclusão definitiva não apaga a trilha histórica.

## Validação local

```powershell
bun run db:migrate
bun test
```

Os testes usam Turso em memória e cobrem o schema e o fluxo completo sem acessar o banco remoto.

## Validação remota

As migrations `001` e `002` foram aplicadas no banco remoto em `2026-11-27`. O backfill processou um prompt existente sem conflitos. As consultas de resumo público, resumo administrativo e lixeira retornaram HTTP 200, confirmando a conexão e a autenticação administrativa.
