-- Fila confiável: o agendador do próprio banco chama a fila da Laura a cada 5 minutos, mas só quando
-- há mensagem parada. Sem isso, uma resposta que falhou só era tentada de novo quando o cliente
-- mandasse outra mensagem (a Vercel grátis só roda rotina uma vez por dia).

-- Já ligadas em produção; repetido aqui para o arquivo funcionar sozinho em um banco novo.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists laura.plataforma_config (
  chave text primary key,
  valor text not null,
  atualizado_em timestamptz not null default now()
);
alter table laura.plataforma_config enable row level security;
-- Sem policy e sem grant: só o servidor (service_role) e o próprio banco enxergam.
revoke all on laura.plataforma_config from anon, authenticated;
grant all on laura.plataforma_config to service_role;

insert into laura.plataforma_config (chave, valor)
values ('pulso_token', encode(extensions.gen_random_bytes(32), 'hex')),
       ('site_url', 'https://ialaura.vercel.app')
on conflict (chave) do nothing;

create or replace function laura.pulso_fila()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_token text;
  v_site text;
begin
  -- Só chama se houver mensagem esperando há mais de 1 minuto (o webhook já tenta na hora).
  if not exists (
    select 1 from laura.webhook_eventos
     where provedor = 'whatsapp' and processado_em is null and tentativas < 5
       and recebido_em < now() - interval '1 minute'
       and (bloqueado_ate is null or bloqueado_ate < now())
  ) then
    return;
  end if;
  select valor into v_token from laura.plataforma_config where chave = 'pulso_token';
  select valor into v_site from laura.plataforma_config where chave = 'site_url';
  if v_token is null or v_site is null then
    return;
  end if;
  perform net.http_post(
    url := v_site || '/api/cron/processar',
    headers := jsonb_build_object('x-pulso', v_token, 'content-type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
end;
$$;
revoke execute on function laura.pulso_fila() from public, anon, authenticated;

-- Agenda (idempotente: refaz se já existir).
select cron.unschedule(jobid) from cron.job where jobname = 'laura-fila';
select cron.schedule('laura-fila', '*/5 * * * *', 'select laura.pulso_fila()');

-- Manutenção:
--   trocar o endereço (domínio próprio):  update laura.plataforma_config set valor = 'https://novo' where chave = 'site_url';
--   trocar o token:  update laura.plataforma_config set valor = encode(extensions.gen_random_bytes(32), 'hex') where chave = 'pulso_token';
