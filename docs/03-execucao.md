---
type: guide
title: "Execução e verificações"
description: "Como instalar, executar, testar e verificar o projeto localmente."
status: "active"
created: "2026-11-27"
updated: "2026-12-16"
---

# Execução e verificações

## Pré-requisitos

- Bun 1.4 ou superior.
- PowerShell no Windows.
- Navegador moderno com suporte a módulos JavaScript.

Verifique o Bun:

```powershell
bun --version
```

## Instalação

Na raiz do projeto:

```powershell
bun install
```

O `bun.lock` fixa as dependências e deve ser versionado.

## Desenvolvimento

```powershell
bun run dev
```

A aplicação fica disponível em `http://localhost:3000`. O servidor observa os arquivos TypeScript do servidor; alterações em HTML e CSS são refletidas ao recarregar o navegador.

Para usar outra porta no PowerShell:

```powershell
$env:PORT=3001
bun run dev
```

## Verificação completa

Execute os comandos em sequência:

```powershell
bun run typecheck
bun test
bun run build
bun run scripts/check-docs.ts
```

Resultado esperado: nenhum erro de tipagem, todos os testes aprovados, a mensagem `Build concluído` e a linha `OK: ... documentos, ... links locais verificados.`

### Quebras de linha no Windows

O `.gitattributes` da raiz fixa as quebras de linha em LF (`* text=auto eol=lf`), inclusive em checkouts no Windows. O `check-docs.ts` também aceita CRLF, para não falhar em cópias antigas. Se o seu clone foi feito antes do `.gitattributes` e você quiser os arquivos em LF, renormalize uma vez na raiz, **com tudo já commitado** (o `reset --hard` descarta alterações não salvas):

```powershell
git rm --cached -r .
git reset --hard
```

## Produção local

```powershell
bun run start
```

Esse comando compila os dois clientes e inicia o Bun servindo `dist/` e a API. A URL continua sendo `http://localhost:3000`, salvo configuração de `PORT`.

## Health check

Com o servidor Bun em execução:

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

Resposta esperada:

```json
{
  "status": "ok",
  "timestamp": "2026-11-27T12:00:00.000Z"
}
```

## Checklist manual

- A página abre sem erros no console.
- O menu móvel abre, fecha e responde à tecla `Escape`.
- O botão de tema alterna a interface e mantém a escolha após recarregar.
- O layout não apresenta rolagem horizontal em 320 px, 768 px e desktop.
- Os links internos levam às seções corretas.
- A navegação por teclado apresenta foco visível.
- As animações não impedem a leitura com movimento reduzido.
- Um prompt pode ser cadastrado, copiado e excluído.
- Um prompt ativo pode ser editado na biblioteca; duplicidade, tags e auditoria são revisadas.
- O painel exibe a lixeira e restaura o prompt.
- A exclusão definitiva exige a chave administrativa.

## Persistência Turso

A integração está implementada. As variáveis estão documentadas em `.env.example`:

```dotenv
TURSO_DATABASE_URL=libsql://banco-de-prompts-concyline.aws-sa-east-1.turso.io
TURSO_AUTH_TOKEN=
ADMIN_KEY=
```

Para executar o migration remoto:

```powershell
bun run db:migrate
```

1. Obtenha um token válido no painel do Turso.
2. Defina `TURSO_AUTH_TOKEN` apenas no ambiente local seguro.
3. Não sobrescreva `.env.local` caso ele já contenha configurações da Vercel CLI.
4. Não versione o token nem o exponha em variáveis destinadas ao navegador.

Para desenvolvimento sem token remoto, use um arquivo local:

```powershell
$env:TURSO_DATABASE_URL = "file:local.db"
$env:ADMIN_KEY = "chave-local-de-teste"
bun run db:migrate
bun run dev
```

A API local passa a usar o arquivo criado. Não use essa configuração de arquivo na Vercel.

## Problemas comuns

### Porta ocupada

Defina outra porta:

```powershell
$env:PORT=3001
bun run dev
```

### Estilos ou JavaScript desatualizados

Recarregue com cache desativado. Em desenvolvimento, o servidor responde com `Cache-Control: no-store`.

### Build não encontrado

Execute `bun run build` antes de `bun src/server.ts` sem a flag `--dev`.

### Erro de tipagem

Execute `bun run typecheck` e corrija o arquivo indicado antes de gerar o build.
