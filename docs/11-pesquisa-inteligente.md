---
type: guide
title: "Pesquisa inteligente com Jev"
description: "Busca semântica de prompts por significado usando Jev 1.14."
status: "active"
created: "2026-11-27"
updated: "2026-11-27"
---

# Pesquisa inteligente com Jev

## Objetivo

Encontrar prompts pelo significado da consulta, sem exigir que o visitante use exatamente as mesmas palavras do cadastro.

## Campos analisados

- Título.
- Descrição.
- Conteúdo.
- Categoria.
- Tags automáticas ou manuais existentes.

## Fluxo

1. O visitante digita pelo menos três caracteres.
2. A API seleciona até 30 candidatos ativos por correspondência textual e registros recentes.
3. O Jev recebe a consulta e os candidatos.
4. Cada candidato recebe uma pergunta `noul` sobre relevância.
5. A consulta é dividida em palavras significativas, ignorando termos como “preciso”, “de”, “um” e “prompt”.
6. Correspondências diretas em título, descrição, categoria ou tags entram garantidamente, mesmo quando o Jev é conservador.
7. Menções apenas no corpo dependem da aprovação semântica do Jev para evitar falsos positivos.
6. O Jev acrescenta relações semânticas e ordena os resultados acima de `0.72`.
8. A interface exibe no máximo 20 resultados, sem percentuais e já ordenados do mais relevante para o menos relevante.

A rota é `POST /api/prompts/search`.

## Resposta

```json
{
  "items": [],
  "mode": "semantic"
}
```

A probabilidade é usada apenas internamente para filtrar e ordenar. A interface não exibe percentuais nem explicações geradas.

## Fallback

Se o Jev estiver indisponível, a API repete a busca textual no Turso, considerando também as tags. Nesse caso, `mode` será `fallback` e a interface informará a limitação.

## Por que Jev

O Jev é especializado em decisões tipadas e probabilidades. Para pesquisa, essa característica é mais direta que gerar texto livre. O DeepSeek continua responsável pelas tags automáticas.

## Validação

A consulta `preciso de um prompt para programador` retornou “Programador Android” em primeiro. A consulta `android` retornou os prompts com correspondência no título ou tags. A consulta `preciso de um prompt pra design` não retornou prompts quando nenhum era diretamente relacionado. A extração de palavras e a combinação entre correspondência direta e semântica evitam falsos vazios e falsos positivos.

## Segurança e custo

- A chave permanece no servidor.
- A consulta tem no máximo 120 caracteres.
- O conteúdo enviado por candidato é limitado a 800 caracteres.
- A chamada tem timeout de 12 segundos.
- A rota deve receber rate limiting para evitar consumo abusivo.
