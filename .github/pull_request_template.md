## O que muda

<!-- Descreva a mudança e o motivo. Cite a issue, se houver (ex.: Closes #12). -->

## Tipo

- [ ] ✨ feat
- [ ] 🐛 fix
- [ ] 📝 docs
- [ ] ♻️ refactor
- [ ] ✅ test
- [ ] 🔧 chore
- [ ] 💄 style

## Como testar

<!-- Passos para a revisão reproduzir e conferir a mudança. -->

## Checklist

- [ ] `bun run typecheck` passou
- [ ] `bun test` passou
- [ ] `bun run build` passou
- [ ] `bun run scripts/check-docs.ts` passou
- [ ] Documentação afetada atualizada no padrão OKF (incluindo `updated`)
- [ ] Nenhum `.env*`, token ou `*.db` no commit
- [ ] Migration nova em arquivo numerado novo, se houver mudança de banco
- [ ] ADR novo em `docs/decisoes/`, se mudar runtime, banco, hospedagem ou autenticação
