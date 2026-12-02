-- Customer traffic light with RFM, rebuilt from the logic of the production dashboard query.
--
-- Recency drives the color. Frequency, value, purchase cycle and year over year travel with it,
-- so the CRM shows who is cooling down and how much the account is worth.
--
--   dias_ultima_compra = reference date - last purchase date + 1
--   so a purchase made today counts as day 1, and 0 means the partner never bought.
--
--   1 to 30    VERDE     current term
--   31 to 60   AMARELO   current term
--   61 to 90   VERMELHO  window before the next kit: anticipate
--   91 to 120  PRETO     skipped a cycle: win back
--   0 or > 120 ROXO      inactive or lead
--
-- The production query read the reference date from the database clock and took the period as a
-- screen parameter. Here the reference date is an argument, so the rule can be tested, and the
-- period is fixed at the last 12 months. Bonus, returns and discounts existed in the original and
-- were left out of this reconstruction.
create or replace function erp.farol_rfm(p_ref date)
returns table (
  codparc                  integer,
  nomeparc                 text,
  codvend                  integer,
  dt_ultima_compra         date,
  dias_ultima_compra       integer,
  vlr_ultima_compra        bigint,
  fat_12m                  bigint,
  fat_12m_anterior         bigint,
  qtd_pedidos_12m          integer,
  qtd_pedidos_12m_anterior integer,
  ciclo_compra_dias        integer,
  acumulado_ano            bigint,
  acumulado_ano_anterior   bigint,
  farol                    text,
  dt_referencia            date
)
language sql
stable
as $$
  with notas as (
    select n.codparc, n.nunota, n.dtneg, n.vlrnota_centavos
    from erp.nota_faturada n
    where n.dtneg <= p_ref
  ),
  ultima as (
    select codparc, max(dtneg) as dt_ultima_compra
    from notas
    group by codparc
  ),
  datas as (
    select distinct codparc, dtneg from notas
  ),
  intervalos as (
    select codparc, dtneg - lag(dtneg) over (partition by codparc order by dtneg) as dias
    from datas
  ),
  ciclo as (
    select codparc, round(avg(dias))::integer as ciclo_compra_dias
    from intervalos
    where dias is not null
    group by codparc
  ),
  agregado as (
    select
      p.codparc,
      p.nomeparc,
      p.codvend,
      u.dt_ultima_compra,
      coalesce(p_ref - u.dt_ultima_compra + 1, 0) as dias_ultima_compra,
      coalesce(sum(n.vlrnota_centavos) filter (where n.dtneg = u.dt_ultima_compra), 0)::bigint as vlr_ultima_compra,
      coalesce(sum(n.vlrnota_centavos) filter (where n.dtneg > p_ref - interval '12 months'), 0)::bigint as fat_12m,
      coalesce(sum(n.vlrnota_centavos) filter (
        where n.dtneg > p_ref - interval '24 months' and n.dtneg <= p_ref - interval '12 months'), 0)::bigint as fat_12m_anterior,
      count(distinct n.nunota) filter (where n.dtneg > p_ref - interval '12 months')::integer as qtd_pedidos_12m,
      count(distinct n.nunota) filter (
        where n.dtneg > p_ref - interval '24 months' and n.dtneg <= p_ref - interval '12 months')::integer as qtd_pedidos_12m_anterior,
      coalesce(sum(n.vlrnota_centavos) filter (
        where extract(year from n.dtneg) = extract(year from p_ref)), 0)::bigint as acumulado_ano,
      coalesce(sum(n.vlrnota_centavos) filter (
        where extract(year from n.dtneg) = extract(year from p_ref) - 1), 0)::bigint as acumulado_ano_anterior
    from erp.parceiro p
    left join ultima u on u.codparc = p.codparc
    left join notas n on n.codparc = p.codparc
    where p.ativo and p.cliente
    group by p.codparc, p.nomeparc, p.codvend, u.dt_ultima_compra
  )
  select
    a.codparc,
    a.nomeparc,
    a.codvend,
    a.dt_ultima_compra,
    a.dias_ultima_compra,
    a.vlr_ultima_compra,
    a.fat_12m,
    a.fat_12m_anterior,
    a.qtd_pedidos_12m,
    a.qtd_pedidos_12m_anterior,
    c.ciclo_compra_dias,
    a.acumulado_ano,
    a.acumulado_ano_anterior,
    case
      when a.dias_ultima_compra > 0   and a.dias_ultima_compra <= 30  then 'VERDE'
      when a.dias_ultima_compra > 30  and a.dias_ultima_compra <= 60  then 'AMARELO'
      when a.dias_ultima_compra > 60  and a.dias_ultima_compra <= 90  then 'VERMELHO'
      when a.dias_ultima_compra > 90  and a.dias_ultima_compra <= 120 then 'PRETO'
      else 'ROXO'
    end as farol,
    p_ref as dt_referencia
  from agregado a
  left join ciclo c on c.codparc = a.codparc
$$;

-- What the daily job reads. Refreshed once a day, so the CRM never queries the ERP live.
create or replace view erp.vw_farol_rfm as
  select * from erp.farol_rfm(current_date);
