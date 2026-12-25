-- 0018: quem passa o orçamento é a equipe (modo escolhido pela empresa)
-- Com o modo ligado, o técnico só informa o defeito e as peças. O escritório define o valor, manda para o
-- cliente e libera o serviço. A regra fica no banco: sem a decisão do escritório, o técnico não finaliza.
-- Só acrescenta colunas e funções e troca o corpo de duas funções (mesma assinatura). Nada é apagado.

alter table laura.empresas add column if not exists orcamento_pela_equipe boolean not null default false;

alter table laura.atendimentos add column if not exists diagnostico text check (char_length(diagnostico) <= 1000);
alter table laura.atendimentos add column if not exists diagnostico_pecas text check (char_length(diagnostico_pecas) <= 1000);
alter table laura.atendimentos add column if not exists diagnostico_em timestamptz;
-- diagnostico: esperando o escritório | enviado: cliente recebeu o orçamento | aprovado | recusado
alter table laura.atendimentos add column if not exists aprovacao text
  check (aprovacao in ('diagnostico', 'enviado', 'aprovado', 'recusado'));
alter table laura.atendimentos add column if not exists orcamento_servico text check (char_length(orcamento_servico) <= 200);
-- Mensagem do último orçamento enviado: só o botão desta mensagem aprova (o de um valor antigo não vale).
alter table laura.atendimentos add column if not exists orcamento_wa_id text;
create index if not exists atendimentos_orcamento_wa on laura.atendimentos (orcamento_wa_id) where orcamento_wa_id is not null;
create index if not exists atendimentos_aprovacao on laura.atendimentos (empresa_id, aprovacao)
  where aprovacao in ('diagnostico', 'enviado');

-- O técnico manda o que encontrou. Pode corrigir enquanto o orçamento não foi para o cliente.
create function laura.registrar_diagnostico(p_atendimento uuid, p_defeito text, p_pecas text default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if char_length(trim(coalesce(p_defeito, ''))) < 3 then
    raise exception 'Escreva o defeito que você encontrou.';
  end if;
  update laura.atendimentos a
     set diagnostico = left(trim(p_defeito), 1000),
         diagnostico_pecas = nullif(left(trim(coalesce(p_pecas, '')), 1000), ''),
         diagnostico_em = now(),
         aprovacao = 'diagnostico'
   where a.id = p_atendimento
     and a.status = 'em_andamento'
     and (a.aprovacao is null or a.aprovacao = 'diagnostico')
     and exists (select 1 from laura.membros m
                  where m.id = a.tecnico_id and m.empresa_id = a.empresa_id
                    and m.user_id = (select auth.uid()) and m.ativo);
  if not found then
    raise exception 'Não deu para enviar: a visita precisa estar iniciada, ser sua e ainda não ter orçamento enviado.';
  end if;
end $$;

-- O que o app do técnico precisa saber das visitas dele. Sem valor e sem telefone do cliente.
create function laura.minhas_aprovacoes()
returns table (id uuid, pela_equipe boolean, aprovacao text, diagnostico text, pecas text)
language sql stable security definer set search_path = '' as $$
  select a.id, e.orcamento_pela_equipe, a.aprovacao, a.diagnostico, a.diagnostico_pecas
    from laura.atendimentos a
    join laura.membros m on m.id = a.tecnico_id and m.user_id = (select auth.uid()) and m.ativo
    join laura.empresas e on e.id = a.empresa_id
   where a.status <> 'cancelado'
     and (a.data between (now() at time zone e.fuso)::date and (now() at time zone e.fuso)::date + 7
          or (a.status = 'em_andamento' and a.aprovacao is not null and a.data >= (now() at time zone e.fuso)::date - 60))
$$;

-- Mesma função de 0005, com a trava do modo da equipe ao finalizar.
create or replace function laura.atualizar_status(
  p_atendimento uuid,
  p_status laura.status_atendimento,
  p_nota text default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_precisao real default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_evento bigint;
begin
  if p_status not in ('a_caminho', 'atrasado', 'em_andamento', 'finalizado') then
    raise exception 'Esse status só pode ser alterado pelo escritório.';
  end if;

  if p_status = 'finalizado' and exists (
    select 1 from laura.atendimentos a
      join laura.empresas e on e.id = a.empresa_id and e.orcamento_pela_equipe
      join laura.membros m on m.id = a.tecnico_id and m.user_id = (select auth.uid()) and m.ativo
     where a.id = p_atendimento and coalesce(a.aprovacao, '') not in ('aprovado', 'recusado')
  ) then
    raise exception 'Espere a assistência liberar: o orçamento desta visita ainda não foi decidido.';
  end if;

  update laura.atendimentos a
     set status = p_status
   where a.id = p_atendimento
     and a.status not in ('finalizado', 'cancelado')
     and exists (
       select 1 from laura.membros m
       where m.id = a.tecnico_id and m.user_id = (select auth.uid()) and m.ativo
     );

  if not found then
    raise exception 'Atendimento não encontrado, já encerrado ou de outro técnico.';
  end if;

  select max(e.id) into v_evento from laura.atendimento_eventos e where e.atendimento_id = p_atendimento;
  update laura.atendimento_eventos e
     set nota = coalesce(p_nota, e.nota),
         lat = case when p_lat between -90 and 90 then p_lat end,
         lng = case when p_lng between -180 and 180 then p_lng end,
         precisao_m = p_precisao
   where e.id = v_evento;
end $$;

-- Mesma função de 0009: no modo da equipe, só quem gere a empresa informa valor.
create or replace function laura.registrar_orcamento(
  p_atendimento uuid,
  p_status text,
  p_valor_centavos integer default null,
  p_motivo text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_empresa uuid;
  v_fuso text;
begin
  if p_status not in ('aprovado', 'pensando', 'recusado') then
    raise exception 'Situação do orçamento inválida.';
  end if;
  if p_valor_centavos is not null and (p_valor_centavos < 0 or p_valor_centavos > 10000000) then
    raise exception 'Valor inválido.';
  end if;
  if p_status in ('pensando', 'recusado') and p_valor_centavos is null then
    raise exception 'Informe o valor do orçamento para a Laura poder retomar com o cliente.';
  end if;

  select a.empresa_id into v_empresa
    from laura.atendimentos a
    join laura.empresas emp on emp.id = a.empresa_id
   where a.id = p_atendimento
     and (
       laura.gere(a.empresa_id)
       or (not emp.orcamento_pela_equipe
           and exists (select 1 from laura.membros m
                        where m.id = a.tecnico_id and m.user_id = (select auth.uid()) and m.ativo))
     );
  if v_empresa is null then
    raise exception 'Atendimento não encontrado, de outro técnico, ou o orçamento é feito pela assistência.';
  end if;

  update laura.atendimentos a
     set orcamento_status = p_status,
         orcamento_centavos = p_valor_centavos,
         orcamento_motivo = nullif(left(trim(coalesce(p_motivo, '')), 300), ''),
         valor_centavos = case when p_status = 'aprovado' then coalesce(p_valor_centavos, a.valor_centavos) else a.valor_centavos end
   where a.id = p_atendimento;

  if p_status in ('pensando', 'recusado') then
    select e.fuso into v_fuso from laura.empresas e where e.id = v_empresa;
    insert into laura.lembretes (empresa_id, atendimento_id, destinatario, motivo, enviar_em)
    values (v_empresa, p_atendimento, 'cliente', 'retomar_orcamento',
            laura.dez_horas((now() at time zone v_fuso)::date + 3, v_fuso))
    on conflict do nothing;
  else
    update laura.lembretes l set status = 'cancelado'
     where l.atendimento_id = p_atendimento and l.motivo = 'retomar_orcamento' and l.status = 'pendente';
  end if;
end $$;

-- Decisão do escritório, tudo ou nada: situação, valor e lembrete mudam juntos.
--   aprovado  → libera o serviço (sem valor = sem cobrança, por exemplo garantia)
--   recusado  → encerra sem serviço (com valor, a Laura retoma o orçamento em 3 dias)
--   reabrir   → volta para o técnico mandar outro diagnóstico (defeito novo depois de aprovado)
create function laura.decidir_orcamento(p_atendimento uuid, p_decisao text, p_valor_centavos integer default null, p_motivo text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_empresa uuid;
  v_fuso text;
begin
  if p_decisao is null or p_decisao not in ('aprovado', 'recusado', 'reabrir') then
    raise exception 'Escolha se o cliente aprovou ou não.';
  end if;
  if p_valor_centavos is not null and (p_valor_centavos < 0 or p_valor_centavos > 10000000) then
    raise exception 'Valor inválido.';
  end if;

  update laura.atendimentos a
     set aprovacao = case when p_decisao = 'reabrir' then 'diagnostico' else p_decisao end,
         orcamento_status = case
           when p_decisao = 'aprovado' then 'aprovado'
           when p_decisao = 'recusado' and p_valor_centavos > 0 then 'recusado' end,
         orcamento_centavos = case when p_decisao = 'reabrir' then a.orcamento_centavos else p_valor_centavos end,
         orcamento_motivo = nullif(left(trim(coalesce(p_motivo, '')), 300), ''),
         orcamento_wa_id = case when p_decisao = 'reabrir' then null else a.orcamento_wa_id end,
         valor_centavos = case when p_decisao = 'aprovado' then p_valor_centavos end
   where a.id = p_atendimento
     and laura.gere(a.empresa_id)
     and a.status not in ('finalizado', 'cancelado', 'nao_compareceu')
     and (case when p_decisao = 'reabrir' then a.aprovacao in ('aprovado', 'recusado')
               else a.aprovacao in ('diagnostico', 'enviado') end)
  returning a.empresa_id into v_empresa;
  if v_empresa is null then
    raise exception 'Este orçamento já foi decidido ou a visita já terminou. Atualize a página.';
  end if;

  update laura.lembretes l set status = 'cancelado'
   where l.atendimento_id = p_atendimento and l.motivo = 'retomar_orcamento' and l.status = 'pendente';
  if p_decisao = 'recusado' and p_valor_centavos > 0 then
    select e.fuso into v_fuso from laura.empresas e where e.id = v_empresa;
    insert into laura.lembretes (empresa_id, atendimento_id, destinatario, motivo, enviar_em)
    values (v_empresa, p_atendimento, 'cliente', 'retomar_orcamento',
            laura.dez_horas((now() at time zone v_fuso)::date + 3, v_fuso))
    on conflict do nothing;
  end if;
end $$;

-- A agenda do técnico usava o dia em UTC: depois das 21h, as visitas de hoje sumiam. Agora usa o fuso da empresa.
create or replace function laura.meus_atendimentos()
returns table (
  id uuid, data date, periodo laura.periodo, status laura.status_atendimento,
  descricao text, cliente_nome text, endereco text, bairro text, cidade text, servico text
)
language sql stable security definer set search_path = '' as $$
  select a.id, a.data, a.periodo, a.status, a.descricao,
         c.nome, c.endereco, c.bairro, c.cidade, s.nome
  from laura.atendimentos a
  join laura.membros m on m.id = a.tecnico_id and m.user_id = (select auth.uid()) and m.ativo
  join laura.empresas e on e.id = a.empresa_id
  join laura.clientes c on c.id = a.cliente_id
  left join laura.servicos s on s.id = a.servico_id
  where a.status <> 'cancelado'
    -- Visita aberta esperando orçamento, peça ou resposta continua na lista depois do dia marcado.
    and (a.data between (now() at time zone e.fuso)::date and (now() at time zone e.fuso)::date + 7
         or (a.status = 'em_andamento' and a.aprovacao is not null and a.data >= (now() at time zone e.fuso)::date - 60))
  order by a.data, a.periodo
$$;

revoke execute on function laura.registrar_diagnostico(uuid, text, text) from public;
revoke execute on function laura.minhas_aprovacoes() from public;
revoke execute on function laura.decidir_orcamento(uuid, text, integer, text) from public;
grant execute on function laura.decidir_orcamento(uuid, text, integer, text) to authenticated, service_role;
grant execute on function laura.registrar_diagnostico(uuid, text, text) to authenticated, service_role;
grant execute on function laura.minhas_aprovacoes() to authenticated, service_role;
