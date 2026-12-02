---
type: adr
title: "ADR-002 — Persistência com Turso"
description: "Decisão de usar o banco Turso informado para persistir os prompts por meio de uma camada server-side."
status: "accepted"
created: "2026-11-27"
updated: "2026-11-27"
---

# ADR-002 — Persistência com Turso

## Contexto

O banco de prompts precisará armazenar registros reais de forma persistente. A aplicação atual é um site estático e ainda não possui operações de gravação. Foi definido que o Turso será a solução de persistência.

Endpoint informado:

```text
libsql://banco-de-prompts-concyline.aws-sa-east-1.turso.io
```

## Decisão

Usar Turso com libSQL/SQLite para os dados do produto.

- `TURSO_DATABASE_URL` conterá o endpoint do banco.
- `TURSO_AUTH_TOKEN` conterá a credencial de acesso remoto.
- O token será tratado como segredo e não será versionado.
- O navegador não acessará o Turso diretamente.
- As operações serão executadas por uma API server-side ou pelo servidor Bun.
- A integração usará o cliente libSQL para TypeScript quando for implementada.
- O schema e as migrações serão versionados no repositório.
- As consultas usarão parâmetros, evitando concatenação de valores fornecidos pelos usuários.

A escolha não altera imediatamente o deploy estático. A API necessária para gravar dados será definida em uma decisão arquitetural posterior, relacionada ao [ADR-001](001-hospedagem-estatica.md).

## Alternativas consideradas

### Arquivo SQLite local no servidor

Não oferece persistência adequada para funções serverless e dificulta compartilhamento consistente entre instâncias.

### Banco PostgreSQL gerenciado

É uma alternativa válida, mas não foi a solução escolhida para este projeto.

### Acesso direto pelo navegador

Exporia a credencial do banco e transferiria regras de acesso para o cliente, portanto foi descartada.

## Consequências

### Positivas

- Persistência compatível com SQLite e libSQL.
- Banco localizado na região `sa-east-1`.
- Endpoint adequado para integrações server-side.
- Separação clara entre interface e acesso aos dados.

### Negativas

- A integração ainda exige API, schema, migrações e testes.
- O token precisa ser configurado com segurança.
- O site estático atual não pode gravar dados sem uma camada de backend.
- A hospedagem da API ainda precisa ser decidida.

## Estado de implementação

A decisão está aceita e implementada no código. O schema e a migration foram criados, aplicados no Turso remoto e validados com consultas públicas e administrativas.
