-- Teste do modo "orçamento pela equipe". Termina sempre em erro de propósito: nada fica gravado.
-- Mensagem final: ORCAMENTO OK ou PROBLEMAS: ...
do $teste$
declare
  ud uuid := gen_random_uuid(); ut uuid := gen_random_uuid(); uo uuid := gen_random_uuid();
  e uuid; tec uuid; outro uuid; cli uuid; v uuid; falhas text[] := '{}'; n int; x text;
  sufixo text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
begin
  insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  select u, 'authenticated', 'authenticated', 'orc-' || k || '-' || sufixo || '@exemplo.invalid', '{"produto":"laura"}', now(), now()
    from (values (ud, 'd'), (ut, 't'), (uo, 'o')) z(u, k);
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', ud::text, true);
  e := laura.criar_empresa('Orc ' || sufixo, 'orc-' || sufixo, '71999990003', 'Salvador', 'BA', 'Dono');
  update laura.empresas set orcamento_pela_equipe = true where id = e;
  insert into laura.membros (empresa_id, user_id, papel, nome, atende) values (e, ut, 'tecnico', 'Técnico', true) returning id into tec;
  insert into laura.membros (empresa_id, user_id, papel, nome, atende) values (e, uo, 'tecnico', 'Outro', true) returning id into outro;
  insert into laura.clientes (empresa_id, nome, telefone) values (e, 'Cliente', '5571988881111') returning id into cli;
  insert into laura.atendimentos (empresa_id, cliente_id, data, periodo, tecnico_id)
    values (e, cli, (now() at time zone 'America/Bahia')::date, 'manha', tec) returning id into v;

  -- Como o técnico da visita
  perform set_config('request.jwt.claims', json_build_object('sub', ut, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', ut::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform laura.registrar_diagnostico(v, 'motor travado', 'motor'); falhas := falhas || 'aceita diagnóstico antes de iniciar'::text;
  exception when raise_exception then null; end;
  perform laura.atualizar_status(v, 'em_andamento', null, null, null, null);
  begin perform laura.atualizar_status(v, 'finalizado', null, null, null, null); falhas := falhas || 'finaliza sem decisão'::text;
  exception when raise_exception then null; end;
  begin perform laura.registrar_orcamento(v, 'aprovado', 50000, null); falhas := falhas || 'técnico informa valor'::text;
  exception when raise_exception then null; end;
  perform laura.registrar_diagnostico(v, 'motor travado', 'motor, filtro');
  select aprovacao into x from laura.minhas_aprovacoes() where id = v;
  if x is distinct from 'diagnostico' then falhas := falhas || 'diagnóstico não aparece para o técnico'::text; end if;
  begin update laura.atendimentos set aprovacao = 'aprovado' where id = v; get diagnostics n = row_count;
    if n > 0 then falhas := falhas || 'técnico aprova sozinho'::text; end if;
  exception when insufficient_privilege then null; end;

  begin perform laura.decidir_orcamento(v, 'aprovado', 100, null); falhas := falhas || 'técnico decide o orçamento'::text;
  exception when raise_exception then null; end;

  -- Outro técnico da mesma empresa
  perform set_config('request.jwt.claims', json_build_object('sub', uo, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uo::text, true);
  begin perform laura.registrar_diagnostico(v, 'invasão', null); falhas := falhas || 'outro técnico altera o diagnóstico'::text;
  exception when raise_exception then null; end;
  select count(*) into n from laura.minhas_aprovacoes() where id = v;
  if n > 0 then falhas := falhas || 'outro técnico vê a visita'::text; end if;

  -- O escritório aprova; o técnico finaliza
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', ud::text, true);
  begin perform laura.decidir_orcamento(v, null, 65000, null); falhas := falhas || 'aceita decisão vazia'::text;
  exception when raise_exception then null; end;
  perform laura.decidir_orcamento(v, 'recusado', 65000, 'caro');
  select count(*) into n from laura.lembretes where atendimento_id = v and motivo = 'retomar_orcamento' and status = 'pendente';
  if n <> 1 then falhas := falhas || 'recusado com valor não agenda a retomada'::text; end if;
  perform laura.decidir_orcamento(v, 'reabrir', null, null);
  perform laura.decidir_orcamento(v, 'aprovado', 65000, null);
  select count(*) into n from laura.lembretes where atendimento_id = v and motivo = 'retomar_orcamento' and status = 'pendente';
  if n <> 0 then falhas := falhas || 'aprovado deixa a retomada pendente'::text; end if;
  begin perform laura.decidir_orcamento(v, 'recusado', 1, null); falhas := falhas || 'decide duas vezes'::text;
  exception when raise_exception then null; end;
  update laura.atendimentos set data = data - 3 where id = v;
  perform set_config('request.jwt.claims', json_build_object('sub', ut, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', ut::text, true);
  select count(*) into n from laura.meus_atendimentos() m where m.id = v;
  if n <> 1 then falhas := falhas || 'visita aprovada dias depois some da agenda'::text; end if;
  begin perform laura.registrar_diagnostico(v, 'mudei', null); falhas := falhas || 'muda diagnóstico já aprovado'::text;
  exception when raise_exception then null; end;
  perform laura.atualizar_status(v, 'finalizado', null, null, null, null);
  perform set_config('role', 'none', true);
  select status::text || ' ' || valor_centavos into x from laura.atendimentos where id = v;
  if x is distinct from 'finalizado 65000' then falhas := falhas || format('final inesperado: %s', x); end if;

  -- Modo desligado: tudo como antes
  update laura.empresas set orcamento_pela_equipe = false where id = e;
  insert into laura.atendimentos (empresa_id, cliente_id, data, periodo, tecnico_id, status)
    values (e, cli, (now() at time zone 'America/Bahia')::date, 'tarde', tec, 'em_andamento') returning id into v;
  perform laura.atualizar_status(v, 'finalizado', null, null, null, null);
  perform laura.registrar_orcamento(v, 'aprovado', 12000, null);

  if cardinality(falhas) = 0 then raise exception 'ORCAMENTO OK (nada foi gravado)';
  else raise exception 'PROBLEMAS: %', array_to_string(falhas, ' | '); end if;
end
$teste$;
