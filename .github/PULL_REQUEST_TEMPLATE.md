## Resumo das Alterações
<!-- Descreva objetivamente o que foi corrigido, melhorado ou implementado -->

## Issue Relacionada (Obrigatório)
<!-- Sempre vincule a Issue correspondente para rastreabilidade e automação de deploy -->
Closes #

## Tipo de Mudança
- [ ] Correção de Bug (Bug Fix)
- [ ] Melhoria (Improvement / Segurança / UX)
- [ ] Nova Função (Feature)

## Checklist de Qualidade, Motion, Observabilidade & Segurança
- [ ] Issue vinculada acima (`Closes #...` ou `Refs #...`)
- [ ] Catálogo público preservado sem alterações visuais não solicitadas
- [ ] `npm run lint` (`tsc --noEmit`) sem erros
- [ ] `npm run check:arch` aprovado (`arch-contract.json`)
- [ ] Testes unitários/integração (`npm run test:unit`) e E2E (`Playwright`) passando
- [ ] Animações e Skeletons conforme Motion Principles (`MotionPrimitives.tsx`)
- [ ] Sem segredos, PINs ou chaves privadas expostas no frontend ou em logs
