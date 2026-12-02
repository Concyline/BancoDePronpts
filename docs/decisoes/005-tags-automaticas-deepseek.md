---
type: adr
title: "ADR-005 — Tags automáticas com DeepSeek"
description: "Decisão de remover tags manuais e classificá-las com DeepSeek V4.1 Flash 1017."
status: "accepted"
created: "2026-11-27"
updated: "2026-11-27"
---

# ADR-005 — Tags automáticas com DeepSeek

## Contexto

Tags manuais aumentam o esforço de cadastro e produzem classificações inconsistentes. O projeto já usa OpenCode Go para decisões com Jev e possui credencial server-side.

## Decisão

Usar `deepseek-v4.1-flash`, DeepSeek V4.1 Flash 1017, para sugerir tags a partir do título, descrição, categoria e conteúdo.

- Remover o campo de tags do formulário.
- Gerar entre 3 e 6 tags em português.
- Normalizar e limitar as tags.
- Ignorar tags enviadas pelo cliente.
- Usar fallback determinístico em falhas.
- Não bloquear o cadastro por indisponibilidade do modelo.

## Alternativas consideradas

### Manter tags manuais

É simples, mas depende da disciplina do visitante.

### Extrair palavras-chave por regras

Não compreende contexto e produz tags genéricas.

### Usar o Jev

O Jev é especializado em decisões tipadas, não em geração de texto.

## Consequências

### Positivas

- Cadastro mais simples.
- Tags contextuais e consistentes.
- Relacionamento semântico entre prompts.
- Degradação segura.

### Negativas

- Custo e latência adicionais no cadastro.
- Dependência de OpenCode Go.
- Possibilidade de tags genéricas ou ruidosas.
- Necessidade de monitorar consumo.

## Revisão

Revisar após observar qualidade das tags, volume de cadastros e custo. Um fallback local mais sofisticado pode ser adicionado sem alterar a interface.
