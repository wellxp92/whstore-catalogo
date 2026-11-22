# WH Store — Guia Operacional para Agentes e Desenvolvedores (`AGENTS.md`)

Este documento define as regras obrigatórias de engenharia, segurança, fluxo GitHub, design/animação, observabilidade e qualidade para **qualquer agente de IA ou desenvolvedor humano** que trabalhe neste repositório.

---

## 1. Fluxo Obrigatório de GitHub Issues & Pull Requests

Toda alteração no projeto — seja **Correção (Bug Fix)**, **Melhoria (Improvement)** ou **Nova Função (Feature)** — deve seguir estritamente este fluxo:

1. **Criar uma Issue no GitHub primeiro** usando os templates em `.github/ISSUE_TEMPLATE/`:
   - `bug_report.md` para correções.
   - `improvement.md` para refatorações, UI/UX ou melhorias de segurança.
   - `feature_request.md` para novas funcionalidades.
2. **Trabalhar em branch dedicada vinculada à Issue** (ex.: `feat/issue-12-pricing-formula`, `fix/issue-15-rls-lockdown`, `chore/issue-18-observability`).
3. **Respeitar Conventional Commits** (`commitlint.config.cjs`), ex.:
   - `feat(products): calcular preço sugerido automático (#12)`
   - `fix(security): bloquear exposição de PIN e restringir 3 aparelhos (#15)`
4. **Abrir Pull Request (PR) para gerenciar deploys** usando `.github/PULL_REQUEST_TEMPLATE.md`.
   - **Obrigatório mencionar a Issue na descrição do PR** com `Closes #<numero>` ou `Refs #<numero>`.
   - Nenhum deploy vai para produção sem passar no pipeline de CI (`.github/workflows/ci-deploy.yml`): TypeScript lint, Arch-contract, Biome, Knip, testes unitários/integração e Playwright E2E.

---

## 2. Regras de Segurança & Isolamento (Vitrine Pública vs. Painel Admin)

- **Preservação do Catálogo Público**: Não alterar layout, identidade visual ou fluxos da vitrine pública (`src/components/*`).
- **Segurança no Backend (`server.ts` / Cloud SQL PostgreSQL)**:
  - Toda rota `/api/admin/*` exige `requireAuth` e `requireRole(...)`.
  - Autenticação rápida por senha utiliza hash criptográfico `scrypt` (`src/lib/security.ts`) e tokens HMAC-SHA256 em memória (nunca `localStorage`).
  - Acesso restrito à allowlist de e-mails autorizados (`authorizedEmails`) e ao **limite rígido de 3 aparelhos** (`authorized_devices` slots 1..3), com suporte a **WebAuthn Face ID / Biometria**.
  - Nunca expor senhas, PINs, hashes ou chaves privadas para clientes não autenticados ou em bundles `VITE_*`.
- **Supabase RLS**: Manter as políticas definidas em `supabase/rls_hardening.sql` aplicadas no banco Supabase para impedir leitura de `admin_pin`, `authorized_emails`, `orders` e `customers` por usuários `anon`.

---

## 3. Regra de Precificação de Produtos

Em `src/lib/pricing.ts` e no cadastro/edição de produtos (`ProductsView.tsx` + `server.ts`):
- **Preço Sugerido (`suggestedPrice`)** é calculado automaticamente a partir do `costPrice`:
  `((Custo + R$ 10,00 operacional) × 1,35) / (1 - 0,051)`
  (Margem de 35% de lucro + R$ 10,00 custo operacional + taxa de 5,1%).
- O administrador define livremente o **Preço Final (`salePrice`)**.

---

## 4. Motion Principles (`github.com/kylezantos/design-principles`)

Toda interface administrativa deve seguir `src/components/admin/MotionPrimitives.tsx`:
- **Animações exclusivamente em propriedades de compositor** (`transform`, `opacity`) via `motion/react`.
- **Respeito a `useReducedMotion()`** em todas as transições de entrada, saída e modais.
- **Skeletons fiéis ao layout** (`DashboardSkeleton`, `TableSkeleton`, `CatalogGridSkeleton`, `SettingsSkeleton`, `ReportsSkeleton`) em toda tela de carregamento — proibido texto estático `"Carregando..."`.
- **Lazy Loading (`React.lazy` + `<Suspense>`)** por aba em `AdminLayout.tsx` + `TopProgressBar` no topo durante fetches/submits.

---

## 5. Observabilidade, Qualidade & Testes

Antes de finalizar qualquer PR, execute e garanta aprovação em:
- `npm run lint` (`tsc --noEmit`)
- `npm run check:arch` (contrato arquitetural em `arch-contract.json`)
- `npm run test:unit` (testes unitários e integração via `tsx --test`)
- `npm run build` (build de produção Vite)
- Ferramentas configuradas no repositório: **Biome** (`biome.json`), **Commitlint** (`commitlint.config.cjs`), **Knip** (`knip.json`), **Stryker** (`stryker.config.mjs`), **Codecov** (`codecov.yml`) e **Playwright** (`playwright.config.ts`).
- Hooks de observabilidade em `src/server/observability.ts` e `src/lib/observability.ts` (W3C `traceparent`, OpenTelemetry OTLP, Sentry, Datadog, NewRelic).
