# Guia de Contribuição & Fluxo de Deploy — WH Store

Todo ajuste, correção ou nova funcionalidade neste repositório segue obrigatoriamente o fluxo **Issue → Branch → Pull Request → CI → Deploy**.

## Passo a passo obrigatório

1. **Abra uma Issue no GitHub** antes de iniciar qualquer implementação:
   - Use **Bug / Correção** para defeitos.
   - Use **Melhoria** para ajustes visuais, performance, segurança ou UX.
   - Use **Nova Função** para novos módulos ou integrações.
2. **Crie uma branch a partir de `main`**:
   ```bash
   git checkout -b feat/issue-<ID>-descricao-curta
   ```
3. **Escreva commits no padrão Conventional Commits** (`commitlint.config.cjs`):
   ```text
   feat(admin): limita acesso a 3 aparelhos com biometria (#14)
   ```
4. **Abra o Pull Request (PR)** preenchendo o template padrão e **mencionando a Issue** no corpo do PR:
   - `Closes #<ID>` (quando o PR conclui a Issue)
   - `Refs #<ID>` (quando o PR entrega parte da Issue)
5. **Valide os portões de qualidade antes do merge**:
   - `npm run lint`
   - `npm run check:arch`
   - `npm run test:unit`
   - `npm run build`
   - `npx playwright test` (E2E em ambiente de preview)
