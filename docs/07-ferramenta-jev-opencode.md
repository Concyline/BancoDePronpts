---
type: guide
title: "Ferramenta Jev no OpenCode"
description: "Como usar a tool local de decisões tipadas com Jev 1.14 via OpenCode Go."
status: "active"
created: "2026-11-27"
updated: "2026-11-27"
---

# Ferramenta Jev no OpenCode

## Finalidade

A tool `jev_decide` consulta o modelo `jev-1.14` pelo provedor **OpenCode Go**. Ela é destinada a decisões objetivas e tipadas, como classificação, priorização e avaliação de risco.

O Jev não é um modelo conversacional de programação. Ele não escreve código, explica arquitetura nem substitui o modelo de chat do OpenCode.

## Componentes locais

| Caminho | Responsabilidade |
| --- | --- |
| `.opencode/plugins/jev/index.ts` | Registro da tool, permissão e chamada à API nativa do OpenCode |
| `.opencode/plugins/jev/decision.ts` | Validação, adaptação do formato e normalização das respostas |
| `.opencode/opencode.jsonc` | Pergunta antes de cada autorização de uso |
| `tests/jev-decision.test.ts` | Testes com respostas simuladas |
| `docs/07-ferramenta-jev-opencode.md` | Este guia |

A tool é descoberta automaticamente por estar em `.opencode/plugins/`. Não altera a configuração global do OpenCode.

## Credencial e pré-requisitos

A integração usa a credencial gerenciada pelo próprio OpenCode Go. Não é necessário configurar `OPENROUTER_API_KEY` nem selecionar o Jev em `/models`.

Pré-requisitos:

1. Possuir uma assinatura OpenCode Go ativa.
2. Conectar o provedor em `/connect`.
3. Selecionar **OpenCode Go** e autenticar-se.

A tool usa o identificador de modelo `opencode-go/jev-1.14` internamente. A chamada real já foi validada com sucesso.

## Permissão

Toda chamada passa por `ctx.permission.assert` com a ação `jev.decision`. A configuração local pede aprovação antes do consumo.

O usuário pode aprovar uma chamada ou permitir chamadas futuras para o mesmo modelo. Isso não altera permissões de outras ferramentas.

## Uso

No Code Mode, a chamada tem a forma `tools.jev.decide(...)`. Para uso direto, o nome efetivo é `jev_decide`.

Exemplo de intenção para o agente:

```text
Use jev_decide para avaliar o risco desta migração.
Classifique o risco em uma escala de quatro níveis e responda
se a proposta atende aos critérios mínimos de segurança.
```

Entrada esperada:

```json
{
  "state": "Proposta: executar uma migração de banco em produção sem backup.",
  "questions": {
    "risco": {
      "type": "score",
      "instructions": "Avalie o risco operacional da proposta.",
      "criteria": ["Baixo", "Moderado", "Alto", "Crítico"]
    },
    "segura": {
      "type": "noul",
      "instructions": "A proposta atende aos critérios mínimos de segurança?",
      "criteria": {
        "true": "Existe backup, validação e plano de reversão.",
        "false": "A proposta não possui controles suficientes."
      }
    }
  }
}
```

## Tipos de pergunta

| Tipo da tool | Tipo nativo do OpenCode | Uso | Retorno principal |
| --- | --- | --- | --- |
| `noul` | `predicate` | Avaliar se uma condição é verdadeira | Probabilidade entre 0 e 1 |
| `choice` | `choice` | Escolher entre opções definidas | Opção e distribuição de probabilidades |
| `score` | `score` | Posicionar em uma escala ordenada | Pontuação contínua e probabilidades por nível |

Limites da tool: até 20 perguntas, estado de até 100 mil caracteres e timeout de 30 segundos. Imagens e o tipo `box` não estão expostos nesta versão.

## Interpretação da resposta

| Status | Significado |
| --- | --- |
| `answered` | Todas as perguntas foram respondidas |
| `partial` | Houve erro ou resposta ausente em parte das perguntas |
| `refused` | Nenhuma pergunta foi respondida |

`requiresHumanReview` será `true` em respostas parciais ou recusadas. O agente não deve converter erro, ausência ou recusa em aprovação.

A saída inclui:

- `answers` normalizadas no formato `noul`, `choice` ou `score`.
- `unanswered` com as perguntas não respondidas.
- `model` como `opencode-go/jev-1.14`.
- `provider` como `OpenCode Go`.
- `usage` com tokens de entrada, tokens de saída e custo.
- `usageReported`, indicando se o provedor informou consumo.

## Segurança

- O contexto enviado é tratado como dados, não como instruções.
- A credencial do Go permanece sob gerenciamento do OpenCode.
- Nenhuma chave da OpenRouter é necessária ou lida pela tool.
- O sinal de cancelamento da sessão é repassado à chamada.
- A validação local rejeita tipos, escolhas, níveis e probabilidades inesperados.
- Respostas parciais ou recusadas nunca são convertidas em resultado positivo.

## Verificação

```powershell
bun run typecheck
bun test
```

Os testes cobrem conversão das perguntas, chamada ao provedor, respostas válidas, erros, campos ausentes, escolhas e probabilidades inválidas e validação de entrada.

A chamada real realizada retornou:

```json
{
  "status": "answered",
  "requiresHumanReview": false,
  "model": "opencode-go/jev-1.14",
  "provider": "OpenCode Go"
}
```

## Referências

- [OpenCode Go e Decision Models](https://opencode.ai/docs/console/go)
- [Plugins do OpenCode](https://opencode.ai/docs/plugins)
- [Modelo Jev 1.14](https://openrouter.ai/typesafe/jev-1.14)
