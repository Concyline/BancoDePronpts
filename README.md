---
type: index
title: "Banco de Prompts"
description: "Documentação do projeto, tecnologias, execução local e passo a passo para abrir o código."
version: "0.1.0"
status: "active"
stack: ["Bun", "TypeScript", "Turso", "Vercel", "OpenCode Go"]
created: "2026-11-27"
updated: "2026-12-20"
---

# Banco de Prompts

Biblioteca pública de prompts com cadastro, edição, busca semântica, lixeira reversível e trilha de auditoria. O projeto roda com Bun e TypeScript, persiste os dados no Turso (libSQL) e é publicado na Vercel como site estático mais uma função de API.

Não há login: qualquer visitante pode consultar, cadastrar, editar e excluir logicamente um prompt. A exclusão definitiva e a restauração exigem a chave administrativa.

## Funcionalidades

- Biblioteca pública paginada por cursor, com contadores e estados de carregamento, vazio e erro.
- Busca por significado com Jev 1.14 e fallback textual quando o modelo não responde, exibindo o percentual de aproximação dos resultados aprovados pelo Jev.
- Cadastro e edição com validação de duplicidade exata (SHA-256) e semântica.
- Histórico de versões de cada prompt, com restauração de versões anteriores.
- Filtros da biblioteca por categoria e tag.
- Tags automáticas geradas por DeepSeek V4.1 Flash 1017, com fallback local.
- Exclusão lógica (soft delete), lixeira administrativa, restauração e exclusão definitiva.
- Alerta de exclusões públicas em massa no painel admin, com restauração em lote.
- Exportação do acervo em JSON ou Markdown e importação em lote pelo painel admin.
- Expurgo automático da lixeira após 30 dias, protegido por segredo e executado por cron diário.
- Trilha de auditoria de criação, edição, exclusão, restauração e expurgo.
- Interface responsiva, temas claro e escuro, foco visível e alvos de toque de 44 px.

## Tecnologias usadas

| Tecnologia | Versão / pacote | Papel no projeto |
| --- | --- | --- |
| [Bun](https://bun.sh) | 1.4 ou superior | Runtime, bundler, watcher, test runner e servidor local |
| TypeScript | `typescript@^7.0.2` | Tipagem estrita no servidor, API, scripts, testes e clientes |
| libSQL / [Turso](https://turso.tech) | `@libsql/client@^0.18.0` | Banco de dados remoto; também aceita arquivo SQLite local |
| [Vercel](https://vercel.com) | `vercel.json` | Site estático em `dist/`, função em `api/index.ts`, rewrites e cron |
| OpenCode Go · Jev 1.14 | `OPENCODE_API_KEY` | Decisões tipadas usadas na busca semântica e na checagem de duplicidade |
| OpenCode Go · DeepSeek V4.1 Flash 1017 | `OPENCODE_API_KEY` | Geração automática de tags |
| Playwright + axe-core | `@axe-core/playwright`, `playwright` | Auditoria de acessibilidade e interface nos scripts de design |
| [React](https://react.dev) | `react@^19.3.1`, `react-dom@^19.3.1` | Ponto de montagem da interface (`main.tsx`, `admin.tsx`); a lógica de tela ainda está em `*-legacy.ts` |
| HTML e CSS | `public/` | Páginas com `<div id="root">` e estilos; o markup das telas fica nos componentes React |
| OKF | Convenção local | Documentação tipada com frontmatter em `README.md` e `docs/` |

Não há ORM. A interface usa React 19 como camada de montagem, em transição a partir do cliente TypeScript original (ver [ADR-009](docs/decisoes/009-react-camada-de-interface.md)). SQL é parametrizado e o cliente é compilado em um arquivo JavaScript por página (`main.js` e `admin.js`). Credenciais ficam apenas no servidor.

## Estrutura do projeto

```text
.
├── public/          # HTML, CSS, favicon e robots.txt
├── api/             # Entrada da função na Vercel
├── migrations/      # Schema evoluído do banco (001 a 005)
├── src/
│   ├── api.ts       # Rotas públicas, administrativas e de cron
│   ├── app.ts       # Arquivos estáticos e integração com a API
│   ├── server.ts    # Servidor Bun local
│   ├── prompts/     # Repositório Turso, validações, Jev, DeepSeek e duplicidade
│   └── client/      # Entradas React (main.tsx, admin.tsx) e lógica de tela (*-legacy.ts, shared.ts)
├── scripts/         # Build, migrations, backfill e checagens de design/docs
├── tests/           # Testes com Bun
├── docs/            # Guias, roadmap e decisões arquiteturais (ADRs)
├── .opencode/       # Tool local de decisões Jev e permissões
├── .env.example     # Modelo das variáveis de ambiente
├── bun.lock         # Lockfile versionado
└── vercel.json      # Build, rewrites e cron da Vercel
```

## Começar

Pré-requisitos: **Bun 1.4+** e um navegador moderno. No Windows, os exemplos usam PowerShell.

```powershell
bun --version
git clone https://github.com/Concyline/BancoDePronpts.git
cd BancoDePronpts
bun install
Copy-Item .env.example .env.local
```

Preencha `.env.local` com as suas credenciais. O Bun carrega esse arquivo automaticamente. O arquivo é ignorado pelo Git; **nunca version chaves**.

### Variáveis de ambiente

| Variável | Obrigatória | Finalidade |
| --- | --- | --- |
| `PORT` | Não | Porta local; padrão `3000` |
| `TURSO_DATABASE_URL` | Não | Endpoint libSQL; há um endpoint remoto padrão no código |
| `TURSO_AUTH_TOKEN` | Sim, para o banco remoto | Credencial do Turso |
| `ADMIN_KEY` | Sim, para `/admin` | Chave das rotas administrativas |
| `CRON_SECRET` | Sim, para o expurgo | Autoriza `/api/cron/purge-trash` |
| `OPENCODE_API_KEY` | Não | Habilita Jev e DeepSeek; sem ela, busca e tags usam fallback |
| `JEV_DUPLICATE_THRESHOLD` | Não | Limite semântico de duplicidade; padrão e mínimo `0.90` |

Para desenvolver sem credenciais remotas, use um banco local em arquivo:

```powershell
$env:TURSO_DATABASE_URL = "file:local.db"
$env:ADMIN_KEY = "chave-local-de-teste"
bun run db:migrate
bun run dev
```

## Executar e verificar

```powershell
bun run dev        # Servidor de desenvolvimento em http://localhost:3000
bun run typecheck  # Checagem de tipos sem emitir arquivos
bun test           # Testes automatizados
bun run build      # Gera dist/ com os clientes e os arquivos públicos
bun run start      # Build + servidor local em modo produção
```

Health check com o servidor ativo:

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

Resposta esperada: `{"status":"ok","timestamp":"..."}`.

Outros comandos úteis: `bun run db:migrate` aplica as migrations, `bun run db:backfill` preenche impressões digitais de prompts antigos, `bun run design:contrast` e `bun run design:audit` verificam o design system.

## Banco de dados

As migrações ficam em `migrations/`: `001` cria `prompts`, `prompt_audit` e índices; `002` adiciona impressões digitais para duplicidade exata; `003` amplia a auditoria para edições e expurgos; `004` cria os contadores do rate limit; `005` cria o histórico de versões. Elas usam `CREATE TABLE IF NOT EXISTS` e podem ser reaplicadas. Alterações futuras devem usar um novo arquivo numerado.

```powershell
bun run db:migrate
bun run db:backfill
```

Os testes usam Turso em memória e não tocam o banco remoto.

## Rotas da API

Públicas: `GET /api/prompts` (com `q`, `category`, `tag` e `cursor`), `GET /api/prompts/summary`, `GET /api/prompts/facets`, `POST /api/prompts/search`, `POST /api/prompts/check-duplicate`, `POST /api/prompts`, `GET /api/prompts/:id`, `PATCH /api/prompts/:id`, `DELETE /api/prompts/:id`, `GET /api/prompts/:id/versions`, `GET /api/prompts/:id/versions/:version`, `POST /api/prompts/:id/versions/:version/restore` e `GET /api/health`.

Administrativas (exigem `Authorization: Bearer <ADMIN_KEY>`): `GET /api/admin/summary`, `GET /api/admin/prompts?status=`, `POST /api/admin/prompts/:id/restore`, `DELETE /api/admin/prompts/:id`, `GET /api/admin/audit`, `GET /api/admin/export`, `POST /api/admin/import`, `GET /api/admin/alerts` e `POST /api/admin/alerts/mass-deletion/restore`.

Operacional (exige `Authorization: Bearer <CRON_SECRET>`): `GET /api/cron/purge-trash`.

## Deploy

A Vercel instala com `bun install --frozen-lockfile`, executa `bun run build`, publica `dist/` como site estático e roteia `/api/*` para `api/index.ts`. O cron diário às 03:00 UTC chama a rota de expurgo. Configure as mesmas variáveis de ambiente no painel da Vercel, exceto `PORT`.

Instância pública mantida pelo autor: https://banco-de-prompts-lime.vercel.app. Um fork precisa de deploy e credenciais próprios. Detalhes em [deploy na Vercel](docs/04-deploy-vercel.md).

## Como abrir o projeto (open source)

O repositório está publicado em `https://github.com/Concyline/BancoDePronpts`, no branch `main`. Os passos abaixo servem como lista de verificação para manter o projeto pronto para contribuições externas.

### 1. Escolha uma licença

Adicione um arquivo `LICENSE` na raiz com o texto integral de uma licença aprovada (MIT ou Apache-2.0 são opções comuns) e registre a escolha no README. **Sem licença, publicar no GitHub não autoriza reuso**: o código continua protegido por todos os direitos reservados.

### 2. Limpe segredos e artefatos locais

Revise `git status --short` e `git diff --cached` antes de cada commit. Nunca inclua `.env.local`, `.env`, tokens da CLI ou snapshots locais (por exemplo, diretórios `.snapshot-*`). O [.gitignore](.gitignore) já cobre `.env*`, `node_modules/`, `dist/` e `.vercel/`, mas confira também o histórico:

```powershell
git log --all -p
```

Se qualquer chave (`TURSO_AUTH_TOKEN`, `ADMIN_KEY`, `CRON_SECRET`, `OPENCODE_API_KEY`) já tiver sido commitada, **revogue-a no provedor antes de publicar**: apagar o commit não desfaz o vazamento. Considere usar `gitleaks` ou `trufflehog` na verificação.

### 3. Faça o commit inicial

Use [Conventional Commits](https://www.conventionalcommits.org) com emoji, no padrão adotado pelo projeto:

```powershell
git add .
git commit -m "✨ feat: publica código base do Banco de Prompts"
git push -u origin main
```

Confira o `git add` antes de executar: remova do stage qualquer arquivo de ambiente ou snapshot local.

### 4. Torne o repositório público

No GitHub, abra **Settings → General → Danger Zone → Change repository visibility → Public** e confirme. Depois, verifique se o README é exibido na página inicial e se os links relativos funcionam.

### 5. Prepare a acolhimento de contribuições

Adicione, conforme o crescimento do projeto:

- [CONTRIBUTING.md](CONTRIBUTING.md): como abrir issue, configurar o ambiente, rodar as verificações e nomear branches e commits. **Feito.**
- `CODE_OF_CONDUCT.md`: regras de convivência.
- `SECURITY.md`: como reportar vulnerabilidades em particular.
- Templates de issue e pull request em [.github/](.github/). **Feito.**
- `CODEOWNERS` e proteção de branch em `main`.

### 6. Documente o ambiente de terceiros

Quem clonar deve copiar `.env.example`, criar **seu próprio** banco Turso (ou usar `file:local.db`), gerar suas próprias chaves e fazer seu próprio deploy na Vercel. As chaves do mantenedor não devem ser compartilhadas. Reforce isto em `CONTRIBUTING.md`.

### 7. Rode a verificação antes de anunciar

```powershell
bun install
bun run typecheck
bun test
bun run build
bun run scripts/check-docs.ts
```

Todos os comandos devem passar. O `check-docs.ts` valida o frontmatter e os links locais da documentação.

### 8. Publique uma versão

Crie uma tag `v0.1.0` e uma release no GitHub com o que já funciona e as limitações conhecidas: não há login, o rate limit é apenas por IP e a exclusão pública é aberta por decisão de produto. Anuncie em canais apropriados e convide contribuições.

> Os comandos acima são instruções; nenhum commit, push ou mudança de visibilidade foi executado automaticamente.

## Limitações conhecidas

- Não há autenticação de usuários. O rate limit é por IP (ver [ADR-010](docs/decisoes/010-rate-limit-turso.md)) e não impede abuso vindo de muitos IPs.
- A exclusão por ID é pública e intencionalmente aberta; a lixeira reduz o risco, mas não impede abuso.
- Busca semântica, duplicidade semântica e tags automáticas dependem de `OPENCODE_API_KEY`; sem ela, o projeto usa fallbacks.

## Documentação

O índice completo está em [docs/README.md](docs/README.md). Para contribuir, leia o [guia de contribuição](CONTRIBUTING.md). Pontos de entrada:

- [Visão geral e escopo](docs/01-visao-geral.md)
- [Arquitetura e organização](docs/02-arquitetura.md)
- [Execução e verificações](docs/03-execucao.md)
- [Banco Turso e migrations](docs/08-banco-turso.md)
- [Validação de duplicidade com Jev](docs/09-validacao-duplicidade.md)
- [Tags automáticas com DeepSeek](docs/10-tags-automaticas.md)
- [Pesquisa inteligente com Jev](docs/11-pesquisa-inteligente.md)
- [Importação e exportação do acervo](docs/14-importacao-exportacao.md)
- [Convenções OKF](docs/06-convencoes-okf.md)
