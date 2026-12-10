-- Teste grátis de 7 dias: guarda se a empresa já usou o teste e quantas cobranças já foram pagas.
-- Só acrescenta colunas; nada é apagado.
alter table laura.assinaturas
  add column if not exists teste_usado_em timestamptz,
  add column if not exists cobrancas_pagas integer not null default 0;

comment on column laura.assinaturas.teste_usado_em is
  'Primeira vez que a assinatura ficou autorizada no Mercado Pago. Preenchida = já usou os 7 dias grátis.';
comment on column laura.assinaturas.cobrancas_pagas is
  'Cobranças pagas no Mercado Pago (summarized.charged_quantity). Indicação só vale depois da primeira.';
