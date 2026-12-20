---
type: guide
title: "Deploy e homologação na Vercel"
description: "Configuração e procedimento para publicar o scaffold em uma URL de homologação."
status: "active"
created: "2026-11-27"
updated: "2026-12-20"
---

# Deploy e homologação na Vercel

## Modalidade atual

A nova versão usa **front-end estático + função Vercel**. A Vercel executa `bun install`, compila os clientes para `dist/` e publica `api/index.ts` como função Node.js.

O servidor Bun é usado no desenvolvimento e na produção local com o mesmo roteador da API. A versão com CRUD, Turso e painel administrativo está publicada em Produção.

## Publicação realizada

| Item | Valor |
| --- | --- |
| Projeto | `aureo-joses-projects/banco-de-prompts` |
| URL de produção | https://banco-de-prompts-lime.vercel.app |
| Deployment | `dpl_GWUbupfAt3umx5qziR6ADc84XrHb` |
| Estado | `READY` |
| Build | Concluído com Bun 1.4.4 |
| Verificação | HTTP 200 nas páginas, ativos e API pública |
| Painel | HTTP 401 sem chave; HTTP 200 com `ADMIN_KEY` |
| Duplicidade | Exata detectada; Jev disponível e sugestão semântica com 94% |
| Pesquisa inteligente | Android retornou 4 relacionados; design sem relação retornou vazio; sem percentuais |
| Tags automáticas | DeepSeek configurado no cadastro |
| Proteção | SSO desativado; acesso público liberado |

A Vercel exige que o primeiro deployment de um projeto novo seja de Produção. Após essa primeira publicação, novos deploys podem usar Preview.

A proteção SSO de deployment foi desativada após a publicação. O acesso público está liberado e validado.

## Configuração

O arquivo `vercel.json` define:

| Propriedade | Valor |
| --- | --- |
| Instalação | `bun install --frozen-lockfile` |
| Build | `bun run build` |
| Diretório publicado | `dist` |
| Framework | Nenhum, configuração explícita |
| URLs | Sem barra final |
| API | `/api/*` encaminhado para `/api/index` |
| Expurgo | `/api/cron/purge-trash` encaminhado para o handler da API |
| Admin | `/admin` encaminhado para `/admin.html` |
| Cron | Limpeza da lixeira diariamente às 03:00 UTC |

`PORT` é usado apenas pelo servidor Bun local. Configure no ambiente correspondente da Vercel:

| Variável | Valor |
| --- | --- |
| `TURSO_DATABASE_URL` | `libsql://banco-de-prompts-concyline.aws-sa-east-1.turso.io` |
| `TURSO_AUTH_TOKEN` | Token secreto emitido pelo Turso |
| `ADMIN_KEY` | Chave secreta e forte para o painel |
| `CRON_SECRET` | Segredo usado para autorizar a limpeza automática da lixeira |
| `OPENCODE_API_KEY` | Chave do OpenCode Go usada pelo Jev |
| `JEV_DUPLICATE_THRESHOLD` | Limite de similaridade, padrão e mínimo `0.90` |
| `RATE_LIMIT_DISABLED` | Não configurar em produção; `true` desliga o rate limit |

Nenhuma dessas credenciais deve ter prefixo de variável pública, ser impressa em logs ou incluída no bundle do navegador. `TURSO_AUTH_TOKEN`, `ADMIN_KEY` e `OPENCODE_API_KEY` estão definidas no `.env.local` e armazenadas como segredos no ambiente Production da Vercel. `JEV_DUPLICATE_THRESHOLD` usa o padrão `0.90`; valores configurados abaixo desse mínimo também adotam `0.90`.

Configure também `CRON_SECRET` como segredo no ambiente Production da Vercel. O cron diário chama `/api/cron/purge-trash` com esse valor no cabeçalho Bearer; sem ele, o endpoint não executa a exclusão.

Antes de publicar as mudanças de edição e auditoria, aplique a migration `003` no banco com `bun run db:migrate`.

Antes de publicar o histórico de versões, aplique a migration `005` com `bun run db:migrate`. Sem a tabela `prompt_versions`, as edições falham.

Antes de publicar o rate limit, aplique a migration `004` da mesma forma. Sem a tabela `rate_limits`, a API continua funcionando, mas sem limitar requisições, e registra o erro no log da função.

## Acesso público

O **Deployment Protection/SSO** foi desativado após configurar `TURSO_AUTH_TOKEN` e `ADMIN_KEY`. Qualquer visitante pode usar a biblioteca pública. O painel e suas rotas continuam protegidos pela `ADMIN_KEY` na API.

## Opção 1 — integração com Git

1. Envie o projeto para um repositório Git.
2. Importe o repositório na Vercel.
3. Mantenha as configurações detectadas a partir de `vercel.json`.
4. Execute o deploy e use a URL de **Preview** para homologação.
5. Promova para produção somente após a validação.

O código está no GitHub em `Concyline/BancoDePronpts`; a integração com Git é o caminho recomendado para publicar a partir da `main`.

## Opção 2 — Vercel CLI

Com a CLI autenticada:

```powershell
bunx vercel
```

Para publicar no ambiente de produção:

```powershell
bunx vercel --prod
```

O primeiro deploy de produção já foi executado. Use `bunx vercel` para publicar um Preview quando houver alterações.

## Verificação do deploy

Após o deploy:

1. A página inicial carrega em desktop e móvel.
2. O favicon e a folha de estilo são servidos.
3. O menu e a troca de tema funcionam.
4. As âncoras levam às seções corretas.
5. O console do navegador não apresenta erros.
6. A função `/api/index` é publicada junto de `dist/`.
7. `/api/prompts` responde e o painel `/admin` carrega.
8. `robots.txt` responde com `Disallow: /`.

## Indexação

A página contém `noindex, nofollow` e o `robots.txt` bloqueia crawling. Isso é adequado para homologação. Antes de publicar oficialmente o produto, revise essa configuração.

## Erros comuns

### `bun.lock` ausente

Execute `bun install` e versione o arquivo gerado. A instalação congelada falha se o lockfile não representar o `package.json`.

### Página em branco

Verifique os logs de build e confirme se `dist/index.html`, `dist/styles.css` e `dist/main.js` foram gerados.

### Erro 404 no health check

Confirme se a função `api/index.ts` foi publicada e se o rewrite `/api/:path*` está ativo.

### Abertura exige login da Vercel

O SSO foi desativado neste projeto. Se a proteção for reativada no futuro, será necessário autenticar na Vercel antes de qualquer acesso.

### API retorna 503

Verifique `TURSO_AUTH_TOKEN`, o endpoint e a conectividade com o Turso. Confirme também se a migration foi aplicada.

### Painel retorna 503

Configure `ADMIN_KEY` no ambiente da função Vercel.

### Prompt público não aparece

Verifique se `deleted_at` está preenchido. Prompts na lixeira só aparecem no painel administrativo.
