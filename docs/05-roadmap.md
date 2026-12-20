---
type: roadmap
title: "Roadmap do Banco de Prompts"
description: "Etapas planejadas e critérios de conclusão após o scaffold."
status: "active"
created: "2026-11-27"
updated: "2026-12-20"
---

# Roadmap

## Etapa 1 — scaffold e homologação

**Estado:** implementado e publicado em produção na Vercel.

- Página inicial e identidade visual.
- Temas claro e escuro.
- Servidor Bun e health check.
- TypeScript, testes e build.
- Configuração estática da Vercel.
- Documentação OKF.

**Conclusão:** tipagem, testes, build local e deployment na Vercel aprovados.

## Etapa 2 — cadastro de prompts

**Estado:** implementado e publicado em produção.

- Modelo, schema e validações definidos.
- Turso integrado e migration criada.
- Formulário e API de cadastro implementados.
- Busca e listagem implementadas.
- Função Vercel configurada.
- Testes de integração aprovados.

**Conclusão:** migration aplicada, credenciais configuradas e versão publicada com API validada.

## Etapa 3 — biblioteca

**Estado:** implementada no código local; filtros por categoria e tags aguardam publicação.

- Listar prompts.
- Buscar por título e conteúdo.
- Filtrar por categoria e tags.
- Tratar acervo vazio, carregamento e falhas.
- Garantir paginação ou estratégia equivalente.

**Conclusão:** o usuário encontra um prompt entre registros reais.

## Etapa 4 — manutenção

**Estado:** edição da biblioteca, soft delete, restauração, exclusão definitiva e retenção de 30 dias implementados no código local.

- Excluir prompts publicamente para a lixeira.
- Restaurar pelo painel administrativo.
- Excluir definitivamente com `ADMIN_KEY`.
- Registrar auditoria.
- Editar prompts existentes em janela acessível, com checagem de duplicidade.
- Preservar integridade dos dados.
- Registrar a edição na auditoria e recalcular tags.

**Conclusão parcial:** fluxo validado localmente; a produção depende do deploy, da migration `003` e de `CRON_SECRET` para a retenção automática.

## Etapa 5 — refinamento

**Estado:** em andamento. Rate limit, alertas de exclusão em massa e a revisão de acessibilidade das telas novas estão no código; os demais itens seguem planejados.

- Rate limit para cadastro e exclusão pública. **Implementado no código local** ([ADR-010](decisoes/010-rate-limit-turso.md)); aguarda a migration `004` e a publicação.
- Alertas de exclusões em massa. **Implementado no código local**: o painel admin avisa quando há 10 ou mais exclusões públicas em 60 minutos e permite restaurá-las em lote.
- Moderação (fila de revisão e denúncias).
- Revisão de acessibilidade. **Telas novas revisadas no código local** (alerta de exclusão em massa, importar e exportar, histórico de versões); ver [design system](12-design-system-wcag.md#telas-novas-da-etapa-5-e-6).
- Métricas e observabilidade proporcionais ao produto.
- Ajustes de desempenho.
- Backup e política de retenção.
- Revisão da indexação para publicação.

## Etapa 6 — acervo portátil e histórico

**Estado:** implementada no código local. Importação e exportação ([guia](14-importacao-exportacao.md)) e histórico de versões ([banco](08-banco-turso.md#histórico-de-versões)); aguarda a migration `005` e a publicação.

- Exportar o acervo (ativos ou com a lixeira) em JSON e Markdown. **Implementado.**
- Importar um arquivo JSON pelo painel admin, com prévia, validação e checagem exata de duplicidade. **Implementado.**
- Usar a exportação como base da rotina de backup. **Backup manual documentado**; rotina automática pendente.
- Guardar as versões anteriores de cada prompt a cada edição (migration `005`). **Implementado.**
- Exibir o histórico de versões e permitir restaurar uma versão anterior, com auditoria. **Implementado.**

**Conclusão:** o acervo pode ser levado para fora e recuperado, e nenhuma edição apaga o conteúdo anterior.

## Regra de evolução

Cada etapa começa pela atualização deste roadmap e da documentação envolvida. Decisões que alterem runtime, hospedagem, persistência ou autenticação exigem um ADR próprio.
