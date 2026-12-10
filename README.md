# Meta dos Brownies

Página para acompanhar a meta de R$ 18.000 com venda de brownies.
Os lançamentos ficam na tabela `vendas_brownies` do Supabase (projeto Contabilidade Teófilo).

## Para ativar

1. No Supabase, abra **SQL Editor**, cole o conteúdo de `supabase.sql` e clique em **Run**.
2. No GitHub, abra **Settings → Pages** deste repositório e publique a branch `main` (pasta raiz).
3. Abra a página publicada e entre com o mesmo e-mail e senha do app de contabilidade.

## Arquivos

- `index.html` — casca: login, telas, estilos. Sem lógica.
- `app.js` — lógica do app (Supabase, fila offline, lista, filtros, swipe).
- `service-worker.js` — cache: HTML sempre da rede, assets por versão, SDK offline.

## Ao publicar mudança em `app.js` ou `style.css`

1. Suba o número em `index.html` (`app.js?v=12`, `style.css?v=14`).
2. Suba `VERSAO` e atualize `SHELL` no `service-worker.js`.

Sem isso o aparelho continua servindo o arquivo antigo do cache.
