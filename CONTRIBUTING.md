---
type: guide
title: "Como contribuir"
description: "Fluxo de branches, commits, verificações e regras para enviar contribuições ao Banco de Prompts."
status: "active"
created: "2026-12-16"
updated: "2026-12-18"
---

# Como contribuir

Obrigado por querer ajudar o Banco de Prompts. Este guia explica como preparar o ambiente, organizar o trabalho e enviar um Pull Request. Leia também a [visão geral](docs/01-visao-geral.md) e a [arquitetura](docs/02-arquitetura.md) antes de mexer em rotas, banco ou build.

## Antes de começar

- Para bugs e sugestões, abra uma issue usando um dos modelos. Para mudanças grandes, combine a ideia na issue antes de escrever código.
- Todo trabalho entra por Pull Request para a `main`. Ninguém faz commit ou push direto na `main`; o merge é feito pela mantenedora.

## Ambiente local

Você **não** precisa das chaves de produção. Use um banco SQLite local e chaves de teste próprias.

```powershell
bun install
Copy-Item .env.example .env.local
$env:TURSO_DATABASE_URL = "file:local.db"
$env:ADMIN_KEY = "chave-local-de-teste"
bun run db:migrate
bun run dev            # http://localhost:3000
```

Sem `OPENCODE_API_KEY`, a busca semântica, a checagem de duplicidade semântica e as tags automáticas usam os fallbacks locais. Detalhes em [execução e verificações](docs/03-execucao.md).

Nunca versione `.env.local`, `.env`, tokens, arquivos `*.db` ou snapshots locais. Confira `git status` antes de cada commit.

## Fluxo de trabalho

1. Atualize a sua `main` a partir da `main` do repositório.
2. Crie uma branch a partir dela, em minúsculas e com hífen:

   | Prefixo | Uso |
   | --- | --- |
   | `feat/` | Nova funcionalidade |
   | `fix/` | Correção de bug |
   | `docs/` | Só documentação |
   | `refactor/` | Mudança de código sem alterar comportamento |
   | `test/` | Testes |
   | `chore/` | Manutenção, configuração e ferramentas |

   Exemplo: `feat/filtros-categoria-tags`.
3. Faça commits pequenos e com uma intenção só.
4. Rode as verificações e abra o Pull Request preenchendo o modelo.

## Commits

O projeto usa [Conventional Commits](https://www.conventionalcommits.org) com emoji, no formato:

```text
<emoji> <tipo>(<escopo>): <descrição curta no presente>
```

- O **escopo** indica a área afetada, por exemplo `ui`, `pesquisa`, `admin`, `api`, `banco`, `docs` ou `git`. Ele pode ser omitido quando a mudança atravessa várias áreas.
- A **descrição** fica em português, em minúsculas, sem ponto final e com até cerca de 72 caracteres no total.
- Detalhes, motivos e listas vão no corpo do commit (no GitHub Desktop, o campo *Description*).

| Emoji e tipo | Uso |
| --- | --- |
| `✨ feat:` | Nova funcionalidade |
| `🐛 fix:` | Correção de bug |
| `📝 docs:` | Documentação |
| `♻️ refactor:` | Refatoração |
| `✅ test:` | Testes |
| `🔧 chore:` | Configuração e manutenção |
| `💄 style:` | Ajustes visuais e de estilo |

Exemplos do histórico: `✨ feat(ui): migra interface para React`, `🐛 fix(admin): usa ícones nas ações da lixeira`, `🔧 chore(git): ignora segredos e artefatos locais`.

## Verificações obrigatórias

Todos os comandos abaixo precisam passar antes de abrir ou atualizar um Pull Request:

```powershell
bun run typecheck
bun test
bun run build
bun run scripts/check-docs.ts
```

Mudanças na interface também devem respeitar o [design system e os critérios WCAG](docs/12-design-system-wcag.md); quando possível, rode `bun run design:contrast`.

## Regras do projeto

- **Banco:** migration nova é sempre um arquivo numerado novo em `migrations/` (por exemplo, `004_...sql`). Nunca edite migrations existentes.
- **Decisões:** mudança de runtime, banco, hospedagem ou autenticação exige um ADR novo em [docs/decisoes/](docs/decisoes/).
- **Segurança:** renderize dados do usuário com `textContent`; não use `innerHTML` com dados. Use SQL parametrizado.
- **Documentação:** ao alterar código, atualize a documentação afetada seguindo as [convenções OKF](docs/06-convencoes-okf.md), incluindo o campo `updated` do frontmatter.
- **Idioma:** documentação, mensagens da interface e commits em português.

## Revisão

A mantenedora revisa e faz o merge. Responda aos comentários com novos commits na mesma branch; evite reescrever o histórico depois que a revisão começou.
