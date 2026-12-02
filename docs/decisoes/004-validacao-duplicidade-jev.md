---
type: adr
title: "ADR-004 — Validação de duplicidade com Jev"
description: "Decisão de combinar impressão digital exata e comparação semântica antes do cadastro."
status: "accepted"
created: "2026-11-27"
updated: "2026-11-27"
---

# ADR-004 — Validação de duplicidade com Jev

## Contexto

O cadastro público aceita prompts de qualquer visitante. Sem verificação, o acervo pode acumular conteúdos idênticos ou semanticamente redundantes.

Uma comparação apenas textual não detecta paráfrases. Uma comparação semântica isolada seria mais custosa e menos determinística.

## Decisão

Combinar duas camadas:

1. **Hash exato** do conteúdo normalizado, armazenado no Turso.
2. **Jev 1.14 via OpenCode Go** para sugerir duplicatas ou variações do mesmo template.

Regras:

- Correspondência exata bloqueia o cadastro.
- Correspondência semântica igual ou superior ao limite exige confirmação explícita.
- No limite padrão de `0.90`, uma probabilidade exatamente igual a 90% também gera conflito.
- O limite padrão e mínimo é `0.90`.
- A checagem semântica é degradável: sem Jev, a checagem exata permanece.
- A API repete a validação no momento da criação.
- A chave `OPENCODE_API_KEY` permanece no servidor.

## Alternativas consideradas

### Apenas comparação exata

É barata e determinística, mas não detecta paráfrases.

### Apenas Jev

Adiciona custo e latência a todo cadastro, além de depender de serviço externo para até mesmo duplicatas óbvias.

### Bloquear toda sugestão semântica

Evita duplicatas, mas impede variações úteis de prompts. A confirmação explícita oferece equilíbrio.

## Consequências

### Positivas

- Menos redundância no acervo.
- Sugestões explicáveis ao usuário.
- Proteção determinística para conteúdo idêntico.
- Degradação segura quando o Jev está indisponível.

### Negativas

- Chamadas ao Jev têm custo e latência.
- É necessário configurar `OPENCODE_API_KEY` na Vercel.
- A seleção de candidatos é limitada a oito registros.
- Revalidação no cadastro pode repetir a chamada semântica.

## Revisão

Revisar após observar falsos positivos, volume de cadastros e custo das chamadas. O limite e o número de candidatos podem ser ajustados sem mudar o fluxo.
