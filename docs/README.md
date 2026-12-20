---
type: index
title: "Índice da documentação"
description: "Mapa do conhecimento disponível sobre o Banco de Prompts."
status: "active"
created: "2026-11-27"
updated: "2026-12-20"
---

# Documentação

Os documentos usam o padrão OKF adotado neste projeto: metadados tipados no frontmatter, títulos claros, seções curtas e links relativos.

## Por função

| Documento | Use quando precisar… |
| --- | --- |
| [Visão geral](01-visao-geral.md) | Entender objetivos, público e limites da entrega atual |
| [Arquitetura](02-arquitetura.md) | Localizar componentes e compreender o fluxo das requisições |
| [Execução](03-execucao.md) | Instalar, desenvolver, testar e corrigir problemas locais |
| [Deploy na Vercel](04-deploy-vercel.md) | Publicar ou validar um ambiente de homologação |
| [Roadmap](05-roadmap.md) | Conhecer as próximas etapas e seus critérios de conclusão |
| [Convenções OKF](06-convencoes-okf.md) | Criar ou atualizar documentação |
| [Ferramenta Jev](07-ferramenta-jev-opencode.md) | Configurar e usar decisões tipadas no OpenCode |
| [Banco Turso](08-banco-turso.md) | Aplicar migrations e entender soft delete e auditoria |
| [Retenção da lixeira](08-banco-turso.md#retenção-automática-da-lixeira) | Entender o expurgo automático após 30 dias |
| [Duplicidade com Jev](09-validacao-duplicidade.md) | Entender a validação exata e semântica do cadastro |
| [Tags com DeepSeek](10-tags-automaticas.md) | Conhecer a geração automática de tags |
| [Pesquisa com Jev](11-pesquisa-inteligente.md) | Entender a busca semântica e sua relevância |
| [Design system e AAA](12-design-system-wcag.md) | Consultar diretrizes visuais e critérios de acessibilidade |
| [Auditoria UI/UX](13-auditoria-ui-ux.md) | Acompanhar o protocolo e o quadro de notas |
| [Importação e exportação](14-importacao-exportacao.md) | Fazer backup manual, migrar o acervo ou importar prompts em lote |
| [ADR-001](decisoes/001-hospedagem-estatica.md) | Entender por que o deploy atual é estático |
| [ADR-002](decisoes/002-persistencia-turso.md) | Conhecer o banco escolhido e as regras de acesso |
| [ADR-003](decisoes/003-api-vercel-turso.md) | Entender a API Vercel e o acesso administrativo |
| [ADR-004](decisoes/004-validacao-duplicidade-jev.md) | Conhecer a estratégia de prevenção de duplicatas |
| [ADR-005](decisoes/005-tags-automaticas-deepseek.md) | Entender a classificação automática por tags |
| [ADR-006](decisoes/006-pesquisa-jev.md) | Conhecer a decisão de usar Jev na pesquisa |
| [ADR-007](decisoes/007-design-system-aaa.md) | Entender a modernização visual e de acessibilidade |
| [ADR-008](decisoes/008-retencao-lixeira-30-dias.md) | Entender a política de retenção e expurgo automático |
| [ADR-009](decisoes/009-react-camada-de-interface.md) | Entender a entrada do React e a transição do cliente legado |
| [ADR-010](decisoes/010-rate-limit-turso.md) | Conhecer os limites de requisição por IP e como são guardados |

## Por perfil

### Desenvolvimento

Comece pela [visão geral](01-visao-geral.md), siga para [execução](03-execucao.md) e consulte a [arquitetura](02-arquitetura.md) antes de alterar rotas ou o build.

### Homologação

Siga o [guia da Vercel](04-deploy-vercel.md) e execute a lista de verificação antes de compartilhar a URL.

### Planejamento

Consulte o [roadmap](05-roadmap.md). Cadastro, edição, manutenção, filtros, rate limit, alertas de exclusão em massa, importação/exportação e histórico de versões já estão implementados; moderação, observabilidade, backup automático e desempenho são as próximas etapas.
