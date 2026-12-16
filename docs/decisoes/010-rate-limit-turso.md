---
type: adr
title: "ADR-010 — Rate limit por IP persistido no Turso"
description: "Define os limites de requisição das rotas públicas e onde os contadores são guardados."
status: "proposed"
created: "2026-12-16"
updated: "2026-12-16"
---

# ADR-010 — Rate limit por IP persistido no Turso

## Contexto

O acervo é aberto: qualquer visitante cadastra, edita e exclui logicamente prompts sem login. Cadastro, edição, checagem de duplicidade e pesquisa também consomem o OpenCode Go (Jev e DeepSeek). Sem limite, um único cliente pode esvaziar a biblioteca pela lixeira ou gerar custo com os modelos.

Na Vercel, cada requisição pode cair numa instância diferente da função, então um contador em memória não funciona. O projeto já usa o Turso ([ADR-002](002-persistencia-turso.md)), e não há outro armazenamento disponível.

## Decisão

- Contar requisições por IP e por ação, em janelas fixas, na tabela `rate_limits` (migration `004`).
- Identificar o cliente pelo primeiro IP de `X-Forwarded-For` (ou `X-Real-IP`) e gravar apenas o hash SHA-256 dele.
- Limites iniciais:

  | Ação | Rota | Limite |
  | --- | --- | --- |
  | Cadastro | `POST /api/prompts` | 20 por hora |
  | Edição | `PATCH /api/prompts/:id` | 30 por hora |
  | Exclusão pública | `DELETE /api/prompts/:id` | 20 por hora |
  | Checagem de duplicidade | `POST /api/prompts/check-duplicate` | 60 a cada 10 minutos |
  | Pesquisa inteligente | `POST /api/prompts/search` | 60 a cada 10 minutos |

- Acima do limite, responder `429` com `Retry-After` e `code: "RATE_LIMITED"`.
- Leituras (`GET`), rotas administrativas e o cron não são limitados.
- Falha aberta: se o banco falhar ou a tabela não existir, a requisição segue e o erro vai para o log.
- O cron diário de expurgo apaga contadores com mais de 24 horas.
- `RATE_LIMIT_DISABLED=true` desliga o limite, apenas para desenvolvimento local.

## Consequências

- Cada requisição de escrita faz uma escrita extra no Turso.
- Usuários atrás do mesmo IP (empresa, escola) dividem o limite. Quem troca de IP contorna o limite; moderação e alertas de exclusão em massa continuam no roadmap.
- O cadastro pode usar duas requisições (`POST` com resposta `409` e confirmação), e as duas contam.
- Os valores ficam em `DEFAULT_RATE_LIMITS` (`src/prompts/rate-limit.ts`) e podem ser ajustados sem migration.
- O status é `proposed` até a mantenedora aprovar os limites.

## Alternativas consideradas

- **Contador em memória:** não funciona com várias instâncias da função na Vercel.
- **Firewall/WAF da Vercel:** depende do plano e fica fora do repositório; pode complementar esta decisão no futuro.
- **Serviço externo (Redis/Upstash):** exige uma credencial e um serviço novos, o que é desproporcional para o tamanho atual.
