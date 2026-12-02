---
type: guide
title: "Convenções OKF"
description: "Padrão para criar, organizar e manter documentos de conhecimento do projeto."
status: "active"
created: "2026-11-27"
updated: "2026-11-27"
---

# Convenções OKF

O projeto adota os princípios do OKF: conhecimento tipado, explícito, navegável e fácil de manter. Este documento define a aplicação local desse padrão.

## Metadados

Todo arquivo Markdown de documentação começa com frontmatter YAML:

```yaml
---
type: guide
title: "Título do documento"
description: "Uma frase que explica quando usar o documento."
status: "active"
created: "2026-11-27"
updated: "2026-11-27"
---
```

### Campos

| Campo | Obrigatório | Valores ou formato |
| --- | --- | --- |
| `type` | Sim | `index`, `guide`, `roadmap`, `adr` |
| `title` | Sim | Texto entre aspas |
| `description` | Sim | Uma frase objetiva |
| `status` | Sim | `draft`, `active`, `deprecated`; ADRs também usam `proposed`, `accepted` ou `superseded` |
| `created` | Sim | Data ISO `YYYY-MM-DD` |
| `updated` | Sim | Data da última alteração |

Campos adicionais são permitidos quando necessários, como `version` ou `stack`.

## Escrita

- Usar português, salvo nomes técnicos consolidados.
- Começar com um único título H1.
- Preferir frases diretas e seções curtas.
- Explicar o contexto antes de comandos ou decisões.
- Distinguir fato implementado de proposta.
- Declarar limitações e incertezas.
- Evitar duplicar conteúdo; preferir links relativos.

## Organização

- `README.md` é o ponto de entrada.
- `docs/README.md` é o índice por função e perfil.
- Guias numerados descrevem uma responsabilidade principal.
- Decisões arquiteturais ficam em `docs/decisoes/`.
- O roadmap registra etapas e critérios de conclusão.

## Atualização

Ao alterar um documento:

1. Atualizar o conteúdo afetado.
2. Atualizar `updated`.
3. Ajustar `status` se o documento deixar de representar a realidade.
4. Revisar links e referências cruzadas.
5. Não alterar documentos fora do escopo da mudança.

## Novos documentos

Antes de criar um arquivo, verifique se o conteúdo pertence a um documento existente. Crie um novo apenas quando ele tiver uma finalidade própria e um caminho claro no índice.
