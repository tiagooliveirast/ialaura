-- 0014: faturamento que a Laura trouxe
-- Cada visita marcada pela Laura guarda POR QUE ela é crédito da Laura.
-- Ordem de força (do mais certo ao menos certo):
--   recuperado   → orçamento que não tinha fechado e voltou depois que a Laura retomou
--   retorno      → cliente chamado de volta pela Laura para a manutenção que venceu
--   fora_horario → marcado à noite ou no fim de semana, sem ninguém da empresa respondendo
--   sozinha      → em horário comercial, mas a Laura fez tudo, sem ninguém da equipe na conversa
-- Visita em que a equipe participou da conversa fica sem crédito (null): não contamos o que não é dela.
-- Só acrescenta coluna e função, e preenche o histórico com UPDATE filtrado. Nada é apagado.

alter table laura.atendimentos add column if not exists laura_credito text
  check (laura_credito in ('recuperado', 'retorno', 'fora_horario', 'sozinha'));

-- Histórico: visitas que a Laura já marcou antes desta migração.
update laura.atendimentos a
   set laura_credito = case
         when extract(hour from a.criado_em at time zone e.fuso) < 8
           or extract(hour from a.criado_em at time zone e.fuso) >= 18
           or extract(isodow from a.criado_em at time zone e.fuso) >= 6 then 'fora_horario'
         else 'sozinha'
       end
  from laura.empresas e
 where e.id = a.empresa_id
   and a.origem = 'whatsapp'
   and a.laura_credito is null
   and not exists (
     select 1 from laura.conversas c join laura.mensagens m on m.conversa_id = c.id
      where c.empresa_id = a.empresa_id and c.cliente_id = a.cliente_id
        and m.autor = 'humano' and m.criado_em <= a.criado_em);

-- Quanto a Laura trouxe no período. Valor real = o que o técnico lançou ao finalizar.
-- Visita ainda sem valor (não aconteceu ou o técnico não informou) entra como ESTIMADA
-- pelo ticket médio da empresa nos últimos 90 dias (ou o valor da visita, se ainda não houver ticket).
-- Só o servidor chama (service_role).
create function laura.faturamento_laura(p_inicio timestamptz, p_empresa uuid default null)
returns jsonb
language sql stable security definer set search_path = '' as $$
with
ticket as (
  select e.id as empresa_id,
         coalesce(
           (select round(avg(b.valor_centavos)) from laura.atendimentos b
             where b.empresa_id = e.id and b.status = 'finalizado' and b.valor_centavos > 0
               and b.data >= (now() at time zone e.fuso)::date - 90),
           e.valor_visita_centavos, 0)::bigint as centavos
    from laura.empresas e
   where p_empresa is null or e.id = p_empresa
),
credito as (
  select a.laura_credito, a.status, a.valor_centavos, t.centavos as ticket
    from laura.atendimentos a join ticket t on t.empresa_id = a.empresa_id
   where a.laura_credito is not null
     and a.criado_em >= p_inicio
     and a.status not in ('cancelado', 'nao_compareceu')
),
por as (
  select laura_credito,
         count(*) as visitas,
         count(*) filter (where status = 'finalizado' and valor_centavos > 0) as com_valor,
         coalesce(sum(valor_centavos) filter (where status = 'finalizado' and valor_centavos > 0), 0) as real_centavos,
         coalesce(sum(ticket) filter (where not (status = 'finalizado' and valor_centavos > 0)), 0) as estimado_centavos
    from credito group by laura_credito
),
total_empresa as (
  select coalesce(sum(a.valor_centavos), 0) as centavos
    from laura.atendimentos a
   where a.status = 'finalizado' and a.valor_centavos > 0 and a.criado_em >= p_inicio
     and (p_empresa is null or a.empresa_id = p_empresa)
)
select jsonb_build_object(
  'por_motivo', coalesce((select jsonb_object_agg(laura_credito, jsonb_build_object(
      'visitas', visitas, 'com_valor', com_valor,
      'real_centavos', real_centavos, 'estimado_centavos', estimado_centavos)) from por), '{}'::jsonb),
  'visitas', coalesce((select sum(visitas) from por), 0),
  'real_centavos', coalesce((select sum(real_centavos) from por), 0),
  'estimado_centavos', coalesce((select sum(estimado_centavos) from por), 0),
  'garantido_centavos', coalesce((select sum(real_centavos + estimado_centavos) from por
                                   where laura_credito in ('recuperado', 'retorno', 'fora_horario')), 0),
  'faturamento_registrado_centavos', (select centavos from total_empresa),
  'faturamento_laura_registrado_centavos', coalesce((select sum(real_centavos) from por), 0)
)
$$;
revoke execute on function laura.faturamento_laura(timestamptz, uuid) from public;
grant execute on function laura.faturamento_laura(timestamptz, uuid) to service_role;
