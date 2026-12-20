---
type: guide
title: "Importação e exportação do acervo"
description: "Formato do arquivo, regras de importação e uso da exportação como backup manual."
status: "active"
created: "2026-12-18"
updated: "2026-12-18"
---

# Importação e exportação do acervo

O painel `/admin` tem a seção **Importar e exportar**. As duas operações exigem a `ADMIN_KEY`.

## Exportação

`GET /api/admin/export?format=json|markdown&status=active|all`

- `format=json` (padrão) gera o arquivo que pode ser importado de volta.
- `format=markdown` gera um documento legível, com um bloco de código por prompt. A cerca do bloco cresce quando o conteúdo já tem crases, para não quebrar a formatação.
- `status=active` (padrão) exporta só os ativos; `status=all` inclui a lixeira.
- A resposta vem com `Content-Disposition: attachment` e nome `banco-de-prompts-AAAA-MM-DD`.
- O limite é de 5.000 prompts por arquivo.

### Formato JSON

```json
{
  "format": "banco-de-prompts",
  "version": 1,
  "exportedAt": "2026-12-18T14:00:00.000Z",
  "status": "active",
  "count": 1,
  "items": [
    {
      "title": "Revisão de código",
      "description": "Uma revisão objetiva",
      "content": "Revise o código e aponte melhorias.",
      "category": "Engenharia",
      "tags": ["engenharia", "revisão"],
      "createdAt": 1797600000000,
      "updatedAt": 1797600000000,
      "deletedAt": null
    }
  ]
}
```

IDs não são exportados: cada ambiente gera os seus.

## Importação

`POST /api/admin/import` com o JSON acima no corpo. Com `?dryRun=true`, a API só valida e devolve a prévia, sem gravar nada. O painel sempre mostra a prévia antes de pedir confirmação.

Regras:

- Aceita `format: "banco-de-prompts"` e `version: 1`, com até 200 prompts e 2 MB por arquivo.
- Cada item passa pela mesma validação do cadastro público (título, conteúdo, categoria, descrição e até 8 tags).
- Conteúdo que já existe no acervo, inclusive na lixeira, é ignorado pela checagem exata de duplicidade (SHA-256 do conteúdo normalizado). Repetições dentro do próprio arquivo também são ignoradas.
- A checagem **semântica** (Jev) não é feita na importação, para não gerar custo por item.
- As tags do arquivo são mantidas. Item sem tags recebe as tags locais de fallback, sem chamar o DeepSeek.
- Todos os itens entram como **ativos**, com data de cadastro igual à da importação. `createdAt`, `updatedAt` e `deletedAt` do arquivo são ignorados.
- Cada cadastro fica na auditoria como `create` feito por `admin`, com `source: "import"`.

Resposta:

```json
{ "dryRun": false, "ready": 1, "created": 1, "skipped": [], "invalid": [] }
```

`skipped` e `invalid` trazem `index` (posição no arquivo, a partir de 0), `title` e `reason`.

## Backup manual

Enquanto não existe uma rotina automática, o backup é feito exportando o JSON com `status=all` e guardando o arquivo fora do Turso. Para recuperar, importe o arquivo em um banco vazio. Os itens da lixeira voltam como ativos.
