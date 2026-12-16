---
type: guide
title: "Tags automáticas com DeepSeek"
description: "Geração de tags por conteúdo usando DeepSeek V4.1 Flash 1017."
status: "active"
created: "2026-11-27"
updated: "2026-12-16"
---

# Tags automáticas com DeepSeek

## Modelo

| Item | Valor |
| --- | --- |
| Modelo | `deepseek-v4.1-flash` |
| Nome | DeepSeek V4.1 Flash 1017 |
| Provedor | OpenCode Go |
| Endpoint | `/inference/go/openai/v1/chat/completions` |
| Credencial | `OPENCODE_API_KEY` |

## Fluxo

1. O visitante preenche título, descrição, categoria e conteúdo.
2. O campo manual de tags foi removido do formulário.
3. Após a validação de duplicidade, a API envia o contexto ao DeepSeek.
4. O modelo retorna de 3 a 6 tags em português.
5. As tags são normalizadas, removidas duplicadas e limitadas a 24 caracteres.
6. O prompt é gravado no Turso com as tags geradas.

A chamada usa sessão estável derivada do conteúdo, timeout de dez segundos e saída JSON.

## Fallback

Se a chave estiver ausente, o modelo estiver indisponível ou a resposta for inválida, a aplicação usa:

- A categoria normalizada.
- Palavras relevantes do título.

O cadastro não é bloqueado por falha na geração de tags. A resposta informa `tagging.source` como `deepseek` ou `fallback`.

## Privacidade e custo

- A chave permanece no servidor.
- O conteúdo enviado é limitado a 8 mil caracteres.
- Chamadas usam a cota do OpenCode Go.
- A rota tem rate limit por IP; os limites estão no [ADR-010](decisoes/010-rate-limit-turso.md).

## Validação

Os testes cobrem:

- Modelo e endpoint corretos.
- Cabeçalho de sessão.
- Normalização e remoção de duplicatas.
- Fallback sem chave.
- Fallback em erro HTTP.
- Fallback em JSON inválido.
- Substituição de tags enviadas manualmente pela API.
