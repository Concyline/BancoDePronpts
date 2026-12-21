---
type: guide
title: "Design system e metas de acessibilidade WCAG 2.2 AAA"
description: "Diretrizes visuais, contraste verificado, evidências automatizadas e limites de conformidade."
status: "active"
created: "2026-11-27"
updated: "2026-12-20"
---

# Design system e metas de acessibilidade WCAG 2.2 AAA

## Objetivo

Modernizar a interface com estética profissional, hierarquia clara, consistência visual e excelente experiência do usuário, preservando as funcionalidades existentes. Este documento registra **metas e evidências**, não uma declaração de conformidade plena enquanto não houver laudo manual completo.

## Princípios

- Contraste de texto de pelo menos **7:1** nos temas claro e escuro.
- Contraste de componentes e foco de pelo menos **3:1**.
- Alvos interativos de pelo menos **44 × 44 px**.
- Foco sempre visível com contorno de `2 px`, sem halo.
- Tipografia legível, sem textos abaixo de `0.875rem`.
- Espaçamento de linha de `1.65` no corpo e `1.7` em parágrafos.
- Largura máxima de leitura de `76ch`.
- Nenhuma informação transmitida apenas por cor.
- Respeito a `prefers-reduced-motion`, `forced-colors` e `prefers-contrast`.
- Seleção de cor de texto e fundo pelo usuário nas páginas pública e administrativa, com persistência local e ajuste automático de tokens derivados.
- Blocos de texto corrido com até `76ch`, sem justificação; `hero-description` usa `3em` e os pares de parágrafos dos cards usam `2.55em`, ambos acima de `1.5 ×` o leading.
- Layout responsivo a partir de 320 px, sem rolagem horizontal.
- Nomes acessíveis para campos de busca e controles de filtro.

## Tokens verificados

O script `bun run design:contrast` lê `public/styles.css` e valida automaticamente:

| Grupo | Critério |
| --- | --- |
| Texto principal, secundário e sutil | >= 7:1 sobre fundo, fundo suave e superfície |
| Destaques, ciano, verde, perigo, aviso e sucesso | >= 7:1 sobre os três fundos |
| Texto sobre botões primários e destrutivos | >= 7:1 |
| Foco | >= 3:1 sobre fundo e superfície |
| Bordas fortes | >= 3:1 sobre fundo e superfície |

Os temas usam superfícies opacas para eliminar incerteza de contraste causada por transparência.

## Hierarquia visual

- Cabeçalho persistente com navegação principal e ações alinhadas.
- Seções com eyebrow, título, descrição e ação clara.
- Cards com título, metadados, conteúdo resumido e ações consistentes.
- Modais com título, mensagem, lista de conflitos e ações explícitas.
- Estados de carregamento, vazio, erro e sucesso identificados por texto.

## Semântica e navegação

- `lang="pt-BR"`.
- `header`, `nav`, `main`, `section`, `article` e `footer` nativos.
- Link “Pular para o conteúdo”.
- Rótulos visíveis nos formulários e rótulos ocultos para buscas com apenas ícone.
- `aria-live` para feedback e toast.
- `aria-busy` para listagens em carregamento.
- `role="dialog"` nativo com `aria-labelledby`.
- Filtros do painel como grupo de botões com `aria-pressed`, sem falsa semântica de abas.
- `aria-describedby` no contador do conteúdo do prompt.
- Botões de tema com nome acessível estável e `aria-pressed`.

## Interação

- Confirmações nativas substituídas por modais customizados.
- Escape, botão fechar e clique fora cancelam modais.
- Exclusão definitiva exige confirmação textual.
- Movimento de revelação é desativado com movimento reduzido.
- Estados desabilitados comunicam espera; controles inativos são isentos dos critérios de contraste de texto, mas a opacidade foi elevada para reduzir perda visual.
- Paginação deduplica itens por ID.

## Verificação automatizada

```powershell
bun run design:contrast
bun run design:audit
bun run typecheck
bun test
bun run build
```

O comando `design:audit` utiliza Playwright com Microsoft Edge e axe-core para verificar:

- Temas claro e escuro.
- Viewports de 320, 768 e 1280 px em cada tema.
- Ausência de rolagem horizontal.
- Tamanho mínimo de texto.
- Alvos interativos de 44 px.
- Foco visível por navegação com Tab nos três viewports, exigindo contorno de foco.
- Violações WCAG via axe-core na página pública e no painel; com `ADMIN_KEY`, também no estado autenticado.
- Zoom de texto de 200% em 320 px.
- `prefers-reduced-motion`.
- Captura e verificações computadas em `forced-colors`.
- Link de salto para o conteúdo principal.
- Abertura, navegação e ativação de link do menu mobile.
- Indicador não cromático do filtro ativo.
- Fonte mínima de 16 px em controles de texto.
- Foco inicial seguro em diálogos destrutivos.
- Validação de formulário com `aria-invalid` e mensagem visível.
- Região `aria-live` sempre visível; o anúncio efetivo por leitor de tela permanece como limitação declarada.
- Estado de cores personalizadas com recálculo de texto, fundo, foco, bordas, botão de perigo, `--accent-contrast` e gradientes; CTA medido em 21:1 no par extremo.
- Espaçamento entre parágrafos medido no hero (`3em`, `1.67 ×` o leading) e nos pares adjacentes dos cards (`2.55em`).
- Clique fora, `Shift+Tab`, modificadores e ativação de links do menu mobile.
- Clique repetido em “Carregar mais” com 51 itens mockados: uma requisição e botão desabilitado durante a resposta.
- Hierarquia de cabeçalhos por estado no painel, filtrando elementos visíveis.
- Capturas e relatório JSON no diretório temporário do harness.
- Limitações explícitas: zoom de viewport real, leitor de tela físico e fluxos de escrita não são executados.

## Telas novas da Etapa 5 e 6

Revisão das telas criadas depois da auditoria original, contra os princípios acima:

| Tela | Ajuste |
| --- | --- |
| Alerta de exclusão em massa (admin) | `role="alert"` com `aria-describedby` na mensagem: o aviso é anunciado ao aparecer; borda de `2 px` em `forced-colors`. |
| Importar e exportar (admin) | Foco com contorno de `2 px` sem halo nos campos; arquivo com `aria-describedby` para a ajuda e o resultado; `aria-invalid` quando o JSON é inválido ou não tem itens prontos; erro de importação também no texto da seção; `aria-busy` no botão durante o download. |
| Histórico de versões (público) | Lista com nome acessível e `aria-busy` durante o carregamento; versão selecionada indicada também por borda lateral e pelo texto "em exibição", não só por cor; erros mostrados dentro do diálogo (o toast fica fora do diálogo modal); respostas antigas são descartadas quando outra versão é escolhida. |

Pendente: incluir essas telas no `design:audit` (exige Playwright com Microsoft Edge) e testá-las com leitor de tela físico.

## Limite de conformidade

O script valida tokens de contraste, não substitui auditoria manual completa. A conformidade WCAG 2.2 AAA também depende de testes com leitores de tela, zoom de 200% a 400%, navegação apenas por teclado e verificação de conteúdo dinâmico. Esses pontos fazem parte do protocolo de auditoria adversarial.
