---
type: adr
title: "ADR-006 — Pesquisa inteligente com Jev"
description: "Decisão de usar Jev para relevância semântica e DeepSeek somente para tags."
status: "accepted"
created: "2026-11-27"
updated: "2026-11-27"
---

# ADR-006 — Pesquisa inteligente com Jev

## Contexto

A busca textual exige correspondência de palavras e não entende intenção ou sinônimos. O DeepSeek pode ordenar e explicar resultados, mas gera texto e possui custo maior. O Jev já está integrado e é especializado em decisões tipadas.

## Decisão

Usar Jev 1.14 para avaliar a relevância de cada candidato.

- A consulta deve ter de 3 a 120 caracteres.
- Até 30 candidatos são avaliados.
- Cada candidato recebe uma pergunta `noul`.
- A consulta é dividida em palavras significativas.
- Correspondências diretas em título, descrição, categoria e tags são preservadas.
- Menções apenas no corpo dependem do score semântico.
- O Jev acrescenta relações semânticas e ordena os resultados.
- O corte semântico mínimo é `0.72`.
- A interface não exibe percentual; mostra apenas os prompts aprovados na ordem de relevância.
- DeepSeek permanece apenas na geração de tags.

## Alternativas consideradas

### DeepSeek para pesquisa

Pode gerar explicações, mas é menos direto e mais custoso para classificação.

### Busca textual permanentemente

É barata, mas não compreende significado.

### Embeddings vetoriais

Seria escalável, mas exige infraestrutura e sincronização adicionais não necessárias para o porte atual.

## Consequências

### Positivas

- Busca semântica simples.
- Probabilidade calibrada por candidato.
- Menor custo que geração de texto.
- Reutiliza a integração existente com OpenCode Go.

### Negativas

- Não gera explicações livres.
- Avalia um conjunto limitado de candidatos.
- Latência depende do Jev.
- Precisa de rate limiting.

## Revisão

Revisar quando o acervo crescer ou quando a qualidade da seleção de candidatos limitar os resultados. Nesse momento, embeddings ou FTS podem complementar o Jev.
