-- Simulated ERP schema (fictional data). The real ERP is Sankhya on Oracle; the names below map
-- to its standard partner, salesperson and invoiced-order structures.
create schema if not exists erp;

create table if not exists erp.vendedor (
  codvend   integer primary key,
  apelido   text not null,
  email     text,
  ativo     boolean not null default true
);

create table if not exists erp.parceiro (
  codparc     integer primary key,
  nomeparc    text not null,
  razaosocial text,
  cgc_cpf     text,
  cidade      text,
  uf          char(2),
  codvend     integer references erp.vendedor (codvend),
  cliente     boolean not null default true,
  ativo       boolean not null default true,
  dhalter     timestamp not null default now(),
  -- link written back by the integration, so the ERP knows the partner already exists in the CRM
  id_crm      text
);

create table if not exists erp.nota_faturada (
  nunota            integer primary key,
  codparc           integer not null references erp.parceiro (codparc),
  dtneg             date not null,
  vlrnota_centavos  bigint not null check (vlrnota_centavos >= 0)
);

create index if not exists nota_faturada_parceiro_data on erp.nota_faturada (codparc, dtneg);
