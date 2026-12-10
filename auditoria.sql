-- Fases 5+6 brownie: RPC meu_nivel (fail-closed) + trigger auditoria em vendas_brownies
-- (GLM decidiu, DeepSeek gerou; fn_auditoria e RLS admin-only ja existem da contabilidade)
create or replace function public.meu_nivel()
returns text language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select m.nivel from public.contabilidade_membros m
      where m.ativo = true
        and lower(m.email) = lower(coalesce(auth.jwt()->>'email', ''))
      limit 1),
    'membro');
$$;
revoke all on function public.meu_nivel() from public;
revoke all on function public.meu_nivel() from anon;
grant execute on function public.meu_nivel() to authenticated;
drop trigger if exists trg_auditoria on public.vendas_brownies;
create trigger trg_auditoria
after insert or update or delete on public.vendas_brownies
for each row execute function public.fn_auditoria();
revoke all on function public.fn_auditoria() from public;
revoke all on function public.fn_auditoria() from anon;
revoke all on function public.fn_auditoria() from authenticated;
