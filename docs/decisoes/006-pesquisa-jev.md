---
type: adr
title: "ADR-006 — Pesquisa inteligente com Jev"
description: "Decisão de usar Jev para relevância semântica e DeepSeek somente para tags."
status: "accepted"
created: "2026-11-27"
updated: "2026-12-04"
---

# ADR-006 — Pesquisa inteligente com Jev

## Contexto

A busca textual exige correspondência de palavras e não entende intenção ou sinônimos. O DeepSeek pode ordenar e explicar resultados, mas gera texto e possui custo maior. O Jev já está integrado e é especializado em decisões tipadas.

## Decisão

Usar Jev 1.14 para avaliar a relevância de cada candidato.

- A consulta deve ter de 3 a 120 caracteres.
- Até 30 candidatos são avaliados.
- Cada candidato recebe uma pergunta `noul` que identifica o candidato (`[candidate_N]`, título) e repete a consulta.
- A consulta é dividida em palavras significativas.
- Correspondências diretas em título, descrição, categoria e tags são preservadas.
- Menções apenas no corpo dependem do score semântico.
- O Jev acrescenta relações semânticas e ordena os resultados.
- O corte semântico mínimo é `0.72`.
- A interface exibe o percentual de aproximação e uma barra com cores do design system nos resultados aprovados pelo Jev; entradas por correspondência textual não exibem selo.
- DeepSeek permanece apenas na geração de tags.

## Por que a pergunta identifica o candidato

Sem a identificação do candidato na pergunta, o Jev avalia o estado como um todo e devolve a mesma nota para todos os candidatos. O corte de `0.72` deixa de ser um filtro por candidato e passa a ser um gate global: ou todos os candidatos passam, ou nenhum passa. Medido no acervo real, a pergunta por candidato separou `0.98` do prompt relevante de `0.07` dos demais, com o mesmo custo de tokens do formato anterior.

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
