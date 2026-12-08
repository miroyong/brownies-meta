-- Meta dos Brownies: rode este SQL uma vez no painel do Supabase
-- (projeto Contabilidade Teófilo -> SQL Editor -> New query -> Run)

create table if not exists public.vendas_brownies (
  id uuid primary key default gen_random_uuid(),
  data date not null default current_date,
  brownies integer not null default 0,
  receita numeric(10,2) not null default 0,
  doacoes numeric(10,2) not null default 0,
  custo numeric(10,2) not null default 0,
  observacao text,
  created_at timestamptz not null default now()
);

alter table public.vendas_brownies enable row level security;

-- Só quem está logado (mesmo login do app de contabilidade) acessa.
drop policy if exists "vendas_brownies autenticado" on public.vendas_brownies;
create policy "vendas_brownies autenticado"
  on public.vendas_brownies
  for all
  to authenticated
  using (true)
  with check (true);
