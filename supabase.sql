-- Meta dos Brownies: lançamentos divididos por tipo (entrada/saída),
-- conta (Digital/Físico) e categoria, igual à contabilidade.
-- Rode uma vez no painel do Supabase (SQL Editor) se precisar recriar.

drop table if exists public.vendas_brownies;

create table public.vendas_brownies (
  id uuid primary key default gen_random_uuid(),
  data date not null default current_date,
  tipo text not null check (tipo in ('entrada', 'saida')),
  descricao text not null default '',
  categoria text not null default '',
  conta text not null default 'Físico' check (conta in ('Digital', 'Físico')),
  valor numeric(10,2) not null default 0,
  brownies integer,
  created_at timestamptz not null default now()
);

alter table public.vendas_brownies enable row level security;

drop policy if exists "vendas_brownies autenticado" on public.vendas_brownies;
create policy "vendas_brownies autenticado"
  on public.vendas_brownies
  for all
  to authenticated
  using (true)
  with check (true);
