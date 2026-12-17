---
type: guide
title: "Pesquisa inteligente com Jev"
description: "Busca semântica de prompts por significado usando Jev 1.14."
status: "active"
created: "2026-11-27"
updated: "2026-12-16"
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
4. Cada candidato recebe uma pergunta `noul` que identifica o candidato (`[candidate_N]`, título) e repete a consulta.
5. A consulta é dividida em palavras significativas, ignorando termos como “preciso”, “de”, “um” e “prompt”.
6. Correspondências diretas em título, descrição, categoria ou tags entram garantidamente, mesmo quando o Jev é conservador.
7. Menções apenas no corpo dependem da aprovação semântica do Jev para evitar falsos positivos.
8. O Jev acrescenta relações semânticas e ordena os resultados acima de `0.72`.
9. A interface exibe no máximo 20 resultados, já ordenados do mais relevante para o menos relevante.

A rota é `POST /api/prompts/search`.

### Filtros de categoria e tag

O corpo aceita `category` e `tag` opcionais, além de `query`:

```json
{ "query": "revisar código", "category": "Engenharia", "tag": "java" }
```

Os filtros são aplicados **depois** da pesquisa: a API remove dos resultados os prompts que não pertencem à categoria ou não têm a tag, e `matches` passa a trazer só os itens que sobraram. Como o Jev avalia no máximo 30 candidatos, uma combinação muito restrita pode devolver poucos ou nenhum resultado, mesmo que existam prompts com aquela categoria ou tag fora desses candidatos. A comparação não diferencia maiúsculas de minúsculas. `category` aceita até 40 caracteres e `tag` até 24; valores maiores retornam `400`.

## Por que cada pergunta nomeia o candidato

Sem a identificação do candidato na pergunta, o Jev avalia o estado como um todo e devolve a mesma nota para todos os candidatos (`0.65`, `0.65`, `0.65`), o que transforma o corte de `0.72` em um gate global: ou tudo passa, ou nada passa. Nomeando o candidato e a consulta na pergunta, o Jev passa a distinguir cada candidato (`0.98` para o relevante, `0.07` para os demais) com o mesmo custo de tokens.

## Resposta

```json
{
  "items": [],
  "mode": "semantic",
  "matches": [
    { "id": "abc", "score": 0.94, "source": "jev" }
  ]
}
```

`matches` traz a nota de cada resultado exibido. `source` distingue a aprovação semântica (`jev`) da entrada por correspondência textual (`lexical`), preservada mesmo sem aprovação do Jev.

## Exibição na interface

Cada resultado da pesquisa mostra o percentual de aproximação e uma barra de progresso, com cores do design system:

- A partir de `90%`: selo e barra em `--success-text` e `--success-gradient`.
- De `72%` a `89%`: selo e barra em `--warning-text` e `--warning-gradient`.
- Entrada por correspondência textual: sem selo nem barra; o prompt aparece apenas na listagem.

O selo é textual, então a informação não depende apenas da cor: o texto distingue aprovação semântica de correspondência lexical.

## Fallback

Se o Jev estiver indisponível, a API repete a busca textual no Turso, considerando também as tags. Nesse caso, `mode` será `fallback`, `matches` virá vazio e a interface informará a limitação.

## Por que Jev

O Jev é especializado em decisões tipadas e probabilidades. Para pesquisa, essa característica é mais direta que gerar texto livre. O DeepSeek continua responsável pelas tags automáticas.

## Validação

Executada contra o acervo real, com o Jev respondendo e o Chromium verificando a interface:

| Consulta | Resultado com a pergunta por candidato |
| --- | --- |
| `me ajude com a docum` | “Documentação inicial de projetos” com `94%` |
| `programador android` | “Programador Android” com `98%` e uma entrada textual |
| `design` | “WEB DESIGNER” com `96%` e “Web Designer Loop” com `95%` |
| `como fazer bolo de chocolate` | nenhum resultado (`0.01` em todos os candidatos) |
| `testes automatizados` | “AGente de teste” com `79%` |

Antes da correção, as mesmas consultas devolviam notas idênticas para candidatos sem relação (`0.70` a `0.71`), e o resultado de `me ajude com a docum` vinha apenas do piso textual, sem aprovação semântica.

## Segurança e custo

- A chave permanece no servidor.
- A consulta tem no máximo 120 caracteres.
- O conteúdo enviado por candidato é limitado a 800 caracteres.
- A chamada tem timeout de 12 segundos.
- A rota tem rate limit por IP; os limites estão no [ADR-010](decisoes/010-rate-limit-turso.md).
