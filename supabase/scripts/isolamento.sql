-- Teste de isolamento entre empresas da IA Laura.
-- Cria duas empresas de mentira (A e B), entra como o dono de A e tenta ver, mudar e apagar dados de B
-- por todas as tabelas do schema laura e pelas funções que o app chama.
-- Tudo roda num único bloco que SEMPRE termina em erro de propósito: o banco desfaz tudo e nada fica
-- gravado. A mensagem final diz "ISOLAMENTO OK" ou lista cada problema.
-- Como rodar: cole no SQL Editor do Supabase e execute. (Não fica em supabase/tests, que é do pgTAP.)
do $teste$
declare
  ua uuid := gen_random_uuid();   -- dono de A
  ub uuid := gen_random_uuid();   -- dono de B
  utb uuid := gen_random_uuid();  -- técnico de B
  ea uuid; eb uuid; cli_a uuid; cli_b uuid; at_b uuid; conv_b uuid; tec_b uuid;
  t text; n bigint; falhas text[] := '{}'; tabelas text[];
  sufixo text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  -- Funções que o navegador (papel authenticated) pode chamar. Qualquer outra liberada é falha.
  liberadas text[] := array[
    'atualizar_status(p_atendimento uuid, p_status laura.status_atendimento, p_nota text, p_lat double precision, p_lng double precision, p_precisao real)',
    'criar_empresa(p_nome text, p_slug text, p_telefone text, p_cidade text, p_uf text, p_meu_nome text)',
    'eh_admin()', 'eh_dono(emp uuid)', 'gere(emp uuid)', 'papel_em(emp uuid)', 'meu_mes()', 'meus_atendimentos()',
    'pode_mexer_visita(p_atendimento uuid)', 'tem_laura()', 'visitas_para_helo(p_inicio date, p_fim date)',
    'registrar_orcamento(p_atendimento uuid, p_status text, p_valor_centavos integer, p_motivo text)',
    'registrar_diagnostico(p_atendimento uuid, p_defeito text, p_pecas text)', 'minhas_aprovacoes()',
    'decidir_orcamento(p_atendimento uuid, p_decisao text, p_valor_centavos integer, p_motivo text)'];
begin
  -- 0. Permissões gerais: anônimo não entra no schema; só as funções da lista estão liberadas.
  if has_schema_privilege('anon', 'laura', 'usage') then falhas := falhas || 'anônimo tem acesso ao schema laura'::text; end if;
  -- Tabelas só do servidor (sem empresa_id): o navegador não pode ler.
  foreach t in array array['plataforma_config', 'admins_plataforma'] loop
    if to_regclass('laura.' || t) is not null and has_table_privilege('authenticated', 'laura.' || t, 'select') then
      falhas := falhas || format('navegador consegue ler laura.%s', t);
    end if;
  end loop;
  for t in select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' from pg_proc p
           join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'laura' and has_function_privilege('authenticated', p.oid, 'execute') loop
    if not t = any(liberadas) then falhas := falhas || format('função liberada sem estar na lista: laura.%s', t); end if;
  end loop;

  -- Usuários de teste marcados como da Laura, para não acionar os gatilhos da Helô.
  insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  select u, 'authenticated', 'authenticated', 'teste-' || x || '-' || sufixo || '@exemplo.invalid', '{"produto":"laura"}', now(), now()
    from (values (ua, 'a'), (ub, 'b'), (utb, 'tb')) v(u, x);

  -- Cada dono cria a própria empresa pela mesma função que o app usa.
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', ub::text, true);
  eb := laura.criar_empresa('Teste B ' || sufixo, 'teste-b-' || sufixo, '71999990002', 'Salvador', 'BA', 'Dono B');
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', ua::text, true);
  ea := laura.criar_empresa('Teste A ' || sufixo, 'teste-a-' || sufixo, '71999990001', 'Salvador', 'BA', 'Dono A');

  -- Dados de B em todas as tabelas, gravados pelo servidor (inclui um técnico de B na visita).
  insert into laura.membros (empresa_id, user_id, papel, nome) values (eb, utb, 'tecnico', 'Técnico B') returning id into tec_b;
  insert into laura.clientes (empresa_id, nome, telefone) values (eb, 'Cliente B', '5571988880000') returning id into cli_b;
  insert into laura.atendimentos (empresa_id, cliente_id, data, periodo, tecnico_id)
    values (eb, cli_b, current_date + 1, 'manha', tec_b) returning id into at_b;
  insert into laura.conversas (empresa_id, wa_telefone) values (eb, '5571988880000') returning id into conv_b;
  insert into laura.mensagens (empresa_id, conversa_id, direcao, autor, conteudo) values (eb, conv_b, 'entrada', 'cliente', 'segredo de B');
  insert into laura.servicos (empresa_id, nome) values (eb, 'Serviço B');
  insert into laura.areas_atendimento (empresa_id, cidade) values (eb, 'Cidade B');
  insert into laura.licoes (empresa_id, situacao, resposta_ideal) values (eb, 'quando o cliente pergunta algo', 'responder com calma e clareza');
  insert into laura.lembretes (empresa_id, destinatario, motivo, enviar_em) values (eb, 'cliente', 'vespera', now() + interval '1 day');
  insert into laura.uso_ia (empresa_id, modelo) values (eb, 'teste');
  insert into laura.auditoria (empresa_id, acao) values (eb, 'teste');
  insert into laura.whatsapp_contas (empresa_id, phone_number_id, waba_id) values (eb, 'teste-' || sufixo, 'teste');
  insert into laura.pesquisas (empresa_id, atendimento_id) values (eb, at_b);
  insert into laura.atendimento_fotos (empresa_id, atendimento_id, url, momento) values (eb, at_b, 'https://exemplo.invalid/b.jpg', 'antes');
  insert into laura.helo_avisos (empresa_id, helo_manutencao_id, proxima_data) values (eb, gen_random_uuid(), current_date);
  insert into laura.webhook_eventos (provedor, evento_id, payload, empresa_id) values ('whatsapp', 'teste-' || sufixo, '{}', eb);
  insert into laura.clientes (empresa_id, nome, telefone) values (ea, 'Cliente A', '5571977770000') returning id into cli_a;

  -- Lista de tabelas montada ANTES de trocar de papel (senão as tabelas fechadas nem apareceriam).
  select array_agg(table_name::text order by table_name) into tabelas
    from information_schema.columns where table_schema = 'laura' and column_name = 'empresa_id';
  -- Conferência do próprio teste: toda tabela precisa ter dado de B, senão ela não está sendo testada.
  foreach t in array tabelas loop
    execute format('select count(*) from laura.%I where empresa_id = $1', t) into n using eb;
    if n = 0 then falhas := falhas || format('TESTE INCOMPLETO: sem dado de B em laura.%s (acrescente um insert acima)', t); end if;
  end loop;

  -- Agora como o dono de A, com o papel que o navegador usa.
  perform set_config('role', 'authenticated', true);

  -- 1. Leitura: nenhuma tabela mostra linha de B, nem a própria empresa B.
  foreach t in array tabelas loop
    begin
      execute format('select count(*) from laura.%I where empresa_id = $1', t) into n using eb;
      if n > 0 then falhas := falhas || format('lê %s linha(s) de B em laura.%s', n, t); end if;
    exception when insufficient_privilege then null; -- tabela fechada para o navegador: ótimo
    end;
  end loop;
  select count(*) into n from laura.empresas where id = eb;
  if n > 0 then falhas := falhas || 'lê o cadastro da empresa B (conhecimento, Pix, telefone)'::text; end if;

  -- 2. Escrita: não altera, não apaga, não cria dentro de B e não se coloca como membro de B.
  begin
    update laura.atendimentos set descricao = 'invadido' where id = at_b;
    get diagnostics n = row_count;
    if n > 0 then falhas := falhas || 'altera atendimento de B'::text; end if;
  exception when insufficient_privilege then null; end;
  begin
    delete from laura.clientes where id = cli_b;
    get diagnostics n = row_count;
    if n > 0 then falhas := falhas || 'apaga cliente de B'::text; end if;
  exception when insufficient_privilege then null; end;
  begin
    insert into laura.clientes (empresa_id, nome, telefone) values (eb, 'intruso', '5571900000000');
    falhas := falhas || 'cria cliente dentro de B'::text;
  exception when insufficient_privilege then null; end;
  begin
    insert into laura.membros (empresa_id, user_id, papel, nome) values (eb, ua, 'dono', 'intruso');
    falhas := falhas || 'se coloca como dono de B'::text;
  exception when insufficient_privilege then null; end;
  begin
    update laura.clientes set empresa_id = eb where id = cli_a;
    get diagnostics n = row_count;
    if n > 0 then falhas := falhas || 'move cliente próprio para dentro de B'::text; end if;
  exception when insufficient_privilege then null; end;

  -- 3. Funções que o app chama não abrem nem mudam dados de B. Só vale o "sem permissão" da própria
  --    função (P0001); outro erro (função renomeada, assinatura nova) aparece como falha do teste.
  if laura.pode_mexer_visita(at_b) is not null then falhas := falhas || 'pode_mexer_visita libera visita de B'::text; end if;
  begin
    perform laura.registrar_orcamento(at_b, 'aprovado', 100, null);
    falhas := falhas || 'registrar_orcamento aceita visita de B'::text;
  exception when raise_exception then null;
            when others then falhas := falhas || format('registrar_orcamento deu erro inesperado: %s', sqlerrm); end;
  begin
    perform laura.atualizar_status(at_b, 'finalizado', null, null, null, null);
    falhas := falhas || 'atualizar_status aceita visita de B'::text;
  exception when raise_exception then null;
            when others then falhas := falhas || format('atualizar_status deu erro inesperado: %s', sqlerrm); end;
  begin
    perform laura.registrar_diagnostico(at_b, 'invasão', null);
    falhas := falhas || 'registrar_diagnostico aceita visita de B'::text;
  exception when raise_exception then null;
            when others then falhas := falhas || format('registrar_diagnostico deu erro inesperado: %s', sqlerrm); end;
  begin
    perform laura.decidir_orcamento(at_b, 'aprovado', 100, null);
    falhas := falhas || 'decidir_orcamento aceita visita de B'::text;
  exception when raise_exception then null;
            when others then falhas := falhas || format('decidir_orcamento deu erro inesperado: %s', sqlerrm); end;
  select count(*) into n from laura.minhas_aprovacoes() m where m.id = at_b;
  if n > 0 then falhas := falhas || 'minhas_aprovacoes mostra visita de B'::text; end if;
  select count(*) into n from laura.meus_atendimentos() m where m.id = at_b;
  if n > 0 then falhas := falhas || 'meus_atendimentos mostra visita de B'::text; end if;
  select count(*) into n from laura.meu_mes() where finalizadas > 0 or valor_centavos > 0;
  if n > 0 then falhas := falhas || 'meu_mes soma visitas de outra empresa'::text; end if;
  select count(*) into n from laura.visitas_para_helo(current_date, current_date + 30) v where v.id = at_b;
  if n > 0 then falhas := falhas || 'visitas_para_helo mostra visita de B'::text; end if;
  if (laura.tem_laura() ->> 'empresa_id')::uuid is distinct from ea then falhas := falhas || 'tem_laura não devolve a empresa A'::text; end if;

  -- 4. Conferência do próprio teste: A enxerga os próprios dados (senão "não vê B" não provaria nada).
  select count(*) into n from laura.clientes where id = cli_a;
  if n = 0 then falhas := falhas || 'TESTE INVÁLIDO: dono A não enxerga o próprio cliente'::text; end if;
  select count(*) into n from laura.empresas where id = ea;
  if n = 0 then falhas := falhas || 'TESTE INVÁLIDO: dono A não enxerga a própria empresa'::text; end if;

  if cardinality(falhas) = 0 then
    raise exception 'ISOLAMENTO OK (nada foi gravado)';
  else
    raise exception 'PROBLEMAS: %', array_to_string(falhas, ' | ');
  end if;
end
$teste$;
