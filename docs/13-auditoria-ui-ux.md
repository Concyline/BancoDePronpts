---
type: guide
title: "Auditoria adversarial de UI/UX"
description: "Protocolo de avaliação, auditores, critérios e quadro de notas por rodada."
status: "active"
created: "2026-11-27"
updated: "2026-11-27"
---

# Auditoria adversarial de UI/UX

## Objetivo

Validar o redesign publicado por dois auditores céticos e adversariais até que ambos atribuam nota superior a 90, limitado a cinco rodadas.

## Auditores

| Auditor | Modelo | Perfil |
| --- | --- | --- |
| Auditor 1 | `opencode-go/hy4#high` | Cético, adversarial, foco em acessibilidade e consistência |
| Auditor 2 | `opencode-go/deepseek-v4.1-flash#max` | Cético, adversarial, foco em hierarquia, responsividade e falhas reais de UX |

Cada auditor recebe o site publicado e o contexto dos arquivos, sem poder alterar o projeto. Deve procurar ativamente falsos positivos de conformidade, problemas de contraste, foco, teclado, semântica, responsividade, estados dinâmicos e regressões funcionais.

## Critérios de nota

| Critério | Peso |
| --- | --- |
| Estética profissional e consistência | 15 |
| Hierarquia visual e tipografia | 15 |
| Contraste e WCAG 2.2 AAA | 25 |
| Navegação, foco e semântica | 20 |
| Responsividade e alvos de toque | 15 |
| Preservação funcional e estados de erro | 10 |

## Regra de parada

- Ambos os auditores com nota **maior que 90**.
- Ou ao final da **5ª rodada**.

A cada rodada, o quadro de notas deve ser exibido ao usuário antes de continuar.

## Quadro de notas

| Rodada | Auditor 1 | Auditor 2 | Decisão | Principais ajustes |
| --- | --- | --- | --- | --- |
| 1 | **72** | **76** | Reprovada | Bordas, foco, gestão de foco, toasts, semântica, tipografia, responsividade, paginação e evidência automatizada |
| 2 | **82** | **82** | Reprovada | Correções de contraste, validação, menu, toast, corrida do admin, alvos, foco em erro, 1.4.8 e evidência ampliada |
| 3 | **86** | **85** | Reprovada | Cores personalizadas, 1.4.8, paginação repetida, menu e evidência automatizada |
| 4 | **87** | **86** | Reprovada | CTA custom, 1.4.8 nos cards e evidência do duplo clique |
| 5 | **89** | **89** | Encerrada — regra de parada | CTA custom 21:1, 1.4.8 em pares, duplo clique `loadCalls=1` e foco unificado em 2 px |

## Correções aplicadas após a rodada 4

- `--accent-contrast`, `--on-danger`, `--danger-button`, `--danger-button-hover` e gradientes de estado passaram a ser recalculados no modo de cores personalizadas; o fundo é ajustado quando o par não atinge 7:1.
- Cards usam `2.55em` entre parágrafos; a auditoria mede pares adjacentes e o `hero-description`.
- Duplo clique em “Carregar mais” é exercitado com 51 itens mockados: `loadCalls=1` e botão desabilitado durante a requisição.
- O foco do campo de busca deixou o contorno ciano; usa borda violeta e anel de 2 px, sem halo.
- Evidência: `bun run design:audit` em `dpl_GWUbupfAt3umx5qziR6ADc84XrHb`, `blockers=[]`.

## Resultado final

- Rodada 5 encerrada em **89 / 89**; nenhum auditor superou 90 e a regra de parada foi atingida ao final da 5ª rodada.
- Após o retorno, o foco foi unificado em `2 px` sem halo em todos os elementos e a faixa de tecnologias recebeu heading oculto; sem nova rodada, conforme a regra.
- Evidência final: `blockers=[]`, 6 combinações pública e 6 autenticadas, zero violações axe, zero alvos pequenos e relatório com 4 limitações manuais explícitas.

## Formato exigido dos auditores

Cada auditor deve responder com:

- Nota de 0 a 100.
- Bloqueadores críticos.
- Achados com evidência.
- Verificação do site publicado.
- Correções concretas e priorizadas.
- Declaração explícita se a nota é maior que 90.

## Registro de execução

As rodadas, deployments e evidências automatizadas são registrados neste documento conforme os auditores retornam. O relatório executável é produzido por `bun run design:audit`; o quadro de notas continua sendo preenchido somente após o retorno de ambos os auditores em cada rodada.

## Evidência automatizada inicial

`bun run design:audit` foi executado contra a URL publicada com Microsoft Edge, Playwright e axe-core.

| Verificação | Resultado |
| --- | --- |
| Viewports 320, 768 e 1280 px | Sem rolagem horizontal |
| Texto mínimo | 14 px |
| Foco por teclado | Sem falhas em 30 paradas de Tab |
| Alvos interativos | Sem alvos menores que 44 px |
| axe-core WCAG 2/2.1/2.2 | Sem violações na página pública e no painel |
| Zoom de texto 200% em 320 px | Sem rolagem horizontal |
| Movimento reduzido | `scroll-behavior: auto` |
| Link de salto | Foco transferido para `main#conteudo` |
| Capturas | Diretório temporário `opencode/ui-audit` |

Esta evidência reduz a dependência de inspeção estática, mas ainda não substitui teste com leitor de tela físico nem validação completa de leitura em voz alta.
