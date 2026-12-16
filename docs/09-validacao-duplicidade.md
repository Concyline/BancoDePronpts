---
type: guide
title: "Validação de duplicidade com Jev"
description: "Checagem exata e semântica de prompts antes do cadastro."
status: "active"
created: "2026-11-27"
updated: "2026-12-16"
---

# Validação de duplicidade com Jev

## Objetivo

Evitar cadastros redundantes e sugerir possíveis conflitos de conteúdo antes da persistência.

## Camada exata

O conteúdo é normalizado com Unicode NFKC, conversão para minúsculas e compressão de espaços. Em seguida, é gerado um hash SHA-256.

A migration `002` cria a tabela `prompt_fingerprints`, com:

- Uma impressão digital por prompt.
- Restrição única para o hash.
- Vínculo com o prompt e exclusão em cascata.

Correspondências exatas bloqueiam o cadastro, inclusive quando o prompt original está na lixeira. Nesse caso, a orientação é restaurá-lo pelo painel.

Para preencher impressões de prompts anteriores à migration:

```powershell
bun run db:backfill
```

O comando informa quantos registros foram processados e quantos conflitos já existiam.

## Camada semântica

O Jev 1.14, acessado pelo OpenCode Go, compara o prompt proposto com até oito candidatos ativos.

Os candidatos são selecionados por:

- Mesma categoria.
- Termos do título.
- Trecho inicial do conteúdo.
- Registros mais recentes como fallback.

Cada candidato recebe uma pergunta `noul` que identifica o candidato (`[candidate_N]`, título) e pergunta se ele é duplicata ou variação do prompt proposto. Nomes de projetos, caminhos, links, ordem, formatação e exemplos específicos são ignorados; estrutura, objetivo, etapas e formato do resultado são considerados.

A identificação do candidato é obrigatória: sem ela o Jev avalia o estado como um todo e devolve a mesma probabilidade para todos os candidatos, o que sinaliza como duplicatas prompts de assuntos diferentes.

## Limite

A variável `JEV_DUPLICATE_THRESHOLD` define o limite semântico. Probabilidades iguais ou superiores ao limite geram conflito; o padrão e mínimo permitido são `0.90`.

Valores abaixo de `0.90`, acima de `0.99` ou inválidos usam o padrão `0.90`.

## Fluxo do usuário

1. O visitante envia o formulário.
2. A API executa a checagem exata.
3. Se houver correspondência exata, o cadastro é bloqueado e o existente pode ser copiado.
4. Sem conflito exato, o Jev avalia os candidatos.
5. Sem coincidências, o cadastro é salvo automaticamente.
6. Com coincidências, um pop-up exibe no máximo cinco itens, ordenados da maior para a menor similaridade, com barra de progresso e percentual de probabilidade.
7. O visitante pode voltar e revisar ou confirmar explicitamente o cadastro.
8. A API repete a validação no momento do cadastro para evitar inconsistências.
9. Se a revalidação encontrar duplicidade, a interface reapresenta o mesmo quadro de comparação, inclusive para conflitos exatos.

## Indisponibilidade do Jev

A variável `OPENCODE_API_KEY` contém a chave do OpenCode Go usada exclusivamente no servidor.

Se o Jev estiver indisponível:

- A checagem exata continua funcionando.
- A interface informa que a comparação semântica não foi realizada.
- O cadastro pode prosseguir.
- A resposta da criação registra `semantic.available: false`.

## Segurança

- A chave do Go não vai ao navegador.
- A chamada tem timeout de oito segundos.
- O estado enviado ao Jev é limitado.
- A chave não aparece em logs ou mensagens de erro.
- O limite é configurável sem alterar código.
- A rota tem rate limit por IP; os limites estão no [ADR-010](decisoes/010-rate-limit-turso.md).

## Validação

## Validação em produção

O critério foi ajustado para reconhecer variações do mesmo template mesmo quando nomes de projetos e caminhos diferem. Em Produção, uma variação superficial foi sugerida com probabilidade `0.99`, acima do limite padrão `0.90`. O pop-up e o limite de cinco itens também foram verificados no bundle publicado.

Os testes cobrem:

- Bloqueio exato após normalização.
- Sugestão semântica e confirmação.
- Degradação quando o Jev está indisponível.
- Formato da chamada ao Go.
- Ausência de vazamento da chave em erros.
