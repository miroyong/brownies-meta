# Plano — melhorias do app brownie

Plano do GLM-5.3 (cérebro) executado pelo DeepSeek V4.1 Flash (worker),
orquestrado pelo Muse. App: PWA no GitHub Pages
(miroyong.github.io/brownies-meta), JS puro, Supabase `vendas_brownies`.

## Fases

### Fase 0 — Preparação
- Backup da tabela, baseline de performance, estrutura de arquivos.

### Fase 1 — Offline + fila de sincronização ✅ (v7, commit 86b6009)
- Fila persistente, uuid gerado no cliente, upsert idempotente
  (`onConflict: id`), badge de pendentes, chip "pendente" na lista.
- Compactação criar+editar / criar+excluir; envio ambíguo mantém o delete.
- Sync só após login; 401/403 mantém a fila. Sem mudança de schema.

### Fase 2 — Paginação + busca + filtros ✅ (v8, commit 84ef52c)
- Lista paginada (20 por vez, "Carregar mais", contador "X de Y").
- Busca sem acento/caixa com debounce; filtros combináveis
  tipo + conta + categoria.
- Totais/dashboard sobre o conjunto completo.

### Saldo fixo Digital/Físico ✅ (v9, commit 9d7a16a)
- Card sticky compactando ao rolar, Digital/Físico sempre visíveis,
  hysteresis 70/160.

### Fase 3 — UI ✅ (v10, commit 48cad75)
- Chips de filtro tocáveis (tipo, conta, categoria).
- Destaque do termo buscado com `<mark>` e escape de HTML.
- Swipe direita edita, esquerda exclui com confirmação; menu ⋯ mantido.
- Atalhos rápidos ＋ Entrada (Brownies) e － Saída (Ingredientes).

### Fase 4 — Performance ✅ (v11)
- `app.js` extraído do HTML: `index.html` 44,9 KB → 12,2 KB; JS com cache próprio.
- `type="module"` (defer implícito), `preconnect` para jsdelivr e Supabase.
- Service worker v11: HTML rede-primeiro com prazo de 4 s (cache só como
  fallback offline), assets `?v=` cache-primeiro com revalidação em segundo
  plano, SDK do Supabase pré-cacheado para abrir offline.
- Testado offline de verdade: página + `app.js` + SDK abrem com o servidor
  desligado, zero erro de console.
- Imagens com `decoding="async"` / `loading="lazy"`.
- Minificação não aplicada de propósito: 64 KB crus ≈ 16 KB gzip, o ganho
  real era separar o JS do HTML e cachear assets por versão. Minificar
  exigiria passo de build e travaria a edição direta no GitHub.
- Ao publicar mudança em `app.js`/`style.css`: subir `?v=` no `index.html`
  e `VERSAO` + `SHELL` no `service-worker.js`.

## Riscos (GitHub Pages + Supabase)
- Cache do Pages (~10 min) atrasa deploy novo.
- Idempotência exige constraint UNIQUE antes de publicar JS que usa fila.
- RLS deve ser testada com usuário real.
- Supabase free tier pode pausar projeto inativo; fila local aguenta,
  mas erro de sync precisa ficar visível.

## Testes por fase
- Offline: criar → recarregar persiste → online sincroniza uma única
  linha; forçar sync 2x sem duplicar.
- Lista: seed grande, paginação/filtros/busca, pendente visível.
- UI: swipe em aparelho real, busca com `<script>` escapado,
  saldo fixo sem "pulo".
- Performance: Lighthouse antes/depois.

## Critério de aceite geral
App 100% usável offline, zero duplicatas ao reconectar, lista fluida
no celular com muitos registros.
