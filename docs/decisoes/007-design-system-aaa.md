---
type: adr
title: "ADR-007 — Design system com foco em WCAG 2.2 AAA"
description: "Decisão de modernizar a interface com tokens verificáveis e auditoria adversarial."
status: "accepted"
created: "2026-11-27"
updated: "2026-11-27"
---

# ADR-007 — Design system com foco em WCAG 2.2 AAA

## Contexto

A interface cresceu de forma incremental. Havia textos secundários pequenos, superfícies translúcidas, alvos de toque abaixo de 44 px, foco apenas por contorno simples e uma semântica de abas sem painéis associados no painel administrativo.

## Decisão

Adotar um design system baseado em tokens opacos e verificáveis.

- Paleta clara e escura com contraste de texto >= 7:1.
- Contraste de foco e bordas >= 3:1.
- Superfícies opacas.
- Tipografia secundária mínima de `0.875rem`.
- Parágrafos com até `76ch` e espaçamento ampliado.
- Alvos interativos de 44 px.
- Foco com contorno e halo.
- Rótulos acessíveis para buscas.
- Filtros administrativos como grupo de botões com `aria-pressed`.
- Script `design:contrast` como verificação automatizada.
- Auditoria adversarial com dois subagentes e até cinco rodadas.

## Alternativas consideradas

### Apenas ajustes visuais pontuais

Não garantiria consistência nem permitiria verificar contraste de forma reproduzível.

### Biblioteca de componentes externa

Introduziria dependências e possível regressão funcional, contrariando o princípio de menor mudança.

### Auditoria apenas automatizada

Não cobre leitores de tela, zoom, navegação por teclado e conteúdo dinâmico.

## Consequências

### Positivas

- Contraste verificável por script.
- Mais consistência entre páginas e modais.
- Melhor navegação por teclado e leitores de tela.
- Maior legibilidade e densidade controlada.
- Funcionalidades preservadas.

### Negativas

- Alguns componentes ficam maiores.
- Textos secundários ocupam mais espaço.
- Auditoria adversarial pode exigir rodadas adicionais.
- AAA completo ainda depende de testes manuais.

## Revisão

Revisar após o relatório final dos auditores e após testes manuais com leitor de tela e zoom de 400%.
