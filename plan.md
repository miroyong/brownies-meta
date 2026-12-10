# Plano melhorias app brownie

Atualização 2026-12-10 (decisão GLM).

Stack/decisão: GLM cérebro; DeepSeek worker; Muse orquestra. PWA em GitHub Pages: miroyong.github.io/brownies-meta; JS puro; Supabase tabela vendas_brownies.

## Fases concluídas

- Fase0 preparação: backup/baseline/estrutura.
- Fase1 offline+fila ✅ v7 86b6009: uuid, upsert idempotente, badge/chip pendente, compactação, sync pós-login, 401/403 mantém fila, sem schema.
- Fase2 paginação/busca/filtros ✅ v8 84ef52c: 20, Carregar mais, X de Y, busca sem acento, filtros combináveis, totais completos.
- Saldo fixo ✅ v9 9d7a16a: sticky hysteresis 70/160.
- Fase3 UI ✅ v10 48cad75: chips, mark escape, swipe edita/exclui com confirmação, menu ⋯, atalhos Entrada/Saída (removidos na v11).
- Fase4 Performance ✅ v11 f1ae29f: app.js extraído, index 44,9→12,2KB; module/preconnect; SW HTML rede-primeiro prazo 4s fallback offline; assets ?v= cache-primeiro revalidação; SDK pré-cacheado; testado offline com servidor desligado zero erro; imagens async/lazy; minificação descartada de propósito (build travaria edição no GitHub); ao publicar subir ?v= e VERSAO/SHELL; atalhos rápidos removidos.

## Fase5 proposta (pendente aprovação Manuel)

Confiabilidade PWA/sessão:
- Update forçado SW: skipWaiting + controllerchange; reload 1x só se já havia controller; flag em sessionStorage.
- Revalidar sessão/nível ao voltar online/visível; fail-closed.
- Contexto: lição contabilidade v87 botão admin sumiu por SW/cache antigo + offline forçando membro; HTML rede-primeiro reduz urgência, mas pré-cache só atualiza com novo SW ativo.

## Fase6 proposta (pendente aprovação)

Auditoria admin-only igual contabilidade v86/v87:
- Tabela auditoria + trigger; nível admin/membro; UI/API 403/RLS.
- Incluir vendas_brownies, hoje fora do trigger.
- Executar depois da Fase5.

## Validações pendentes

Checklist: item | build | aparelho | data | resultado

- Swipe em aparelho real | v10/v11 | aparelho real | — | pendente
- Landscape após orientation:any | — | aparelho real | — | sem reteste confirmado
- Futuro botão admin pós-update SW | Fase5 | aparelho real | — | pendente

## Riscos

Base:
- Cache GitHub Pages ~10min.
- UNIQUE e idempotência.
- RLS testar com usuário real.
- Supabase free pausa/erro; sync visível.

Novos:
- Trigger vendas_brownies: RLS/recursão/latência.
- Reload loop/perda de digitação: testar formulário aberto offline→online.
- Fail-closed travar admin em rede instável: testar modo avião/online/visibilitychange/sessão expirada.
- Passe único em aparelho real: swipe+landscape+admin.

## Testes

Base:
- Offline 1 linha, sync 2x.
- Seed grande.
- Swipe aparelho real; busca por script; saldo.
- Lighthouse.

Novos:
- Update SW sem limpar cache manual.
- Admin vê auditoria após update; não-admin sem acesso.
- Formulário aberto offline→online sem perda/reload loop.
- Fail-closed em modo avião/online/visibilitychange/sessão expirada.
- Passe único real: swipe+landscape+admin.

## Aceite

Base:
- Offline 100%.
- Zero duplicatas.
- Lista fluida.

Novo:
- Admin vê auditoria após update.
- Não-admin sem acesso.
- Update sem limpar cache manual.
