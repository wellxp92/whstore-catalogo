# WH Store — Catálogo Público & Painel Administrativo

Sistema comercial da **WH Store** (joias em prata 925, banho ouro 18k e relógios), combinando vitrine pública de alta conversão e painel administrativo completo com Cloud SQL PostgreSQL, Supabase (catálogo/vitrine), controle de estoque, precificação automática, segurança multi-camadas (senha única + limite de 3 aparelhos + biometria WebAuthn), observabilidade e testes automatizados.

## Regras de Engenharia & Fluxo GitHub

Consulte **`AGENTS.md`** e **`CONTRIBUTING.md`**. Todas as tarefas exigem:
- Issue aberta no GitHub antes da codificação;
- Pull Request mencionando a Issue (`Closes #<numero>`) para gerenciar os deploys;
- Conformidade com Motion Principles (`motion/react` + skeletons + lazy loading);
- Passagem nos checks de observabilidade, qualidade (`Biome`, `Commitlint`, `Knip`, `Stryker`, `Arch-Contract`) e testes (`tsx --test`, `Playwright`, `Codecov`).

## Comandos Principais

```bash
npm run dev          # Servidor full-stack Express + Vite na porta 3000
npm run lint         # Verificação TypeScript (tsc --noEmit)
npm run check:arch   # Validação de fronteiras arquiteturais (arch-contract.json)
npm run test:unit    # Testes unitários e de integração
npm run build        # Build de produção Vite
```
