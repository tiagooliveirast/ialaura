-- Teste de isolamento entre empresas da IA Laura.
-- Cria duas empresas de mentira (A e B), entra como o dono de A e tenta ver, mudar e apagar dados de B
-- por todas as tabelas do schema laura e pelas funções que o app chama.
-- Tudo roda dentro de um bloco que SEMPRE termina em erro de propósito: o banco desfaz tudo e
-- nada fica gravado. A mensagem final diz "ISOLAMENTO OK" ou lista cada vazamento.
-- Como rodar: cole no SQL Editor do Supabase (ou psql) e execute.
do $teste$
declare
  ua uuid := gen_random_uuid();
  ub uuid := gen_random_uuid();
  ea uuid; eb uuid; cli_b uuid; at_b uuid; conv_b uuid;
  t text; n bigint; falhas text[] := '{}';
  sufixo text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
begin
  insert into auth.users (id, aud, role, email, created_at, updated_at)
  values (ua, 'authenticated', 'authenticated', 'teste-a-' || sufixo || '@exemplo.invalid', now(), now()),
         (ub, 'authenticated', 'authenticated', 'teste-b-' || sufixo || '@exemplo.invalid', now(), now());

  -- Cada dono cria a própria empresa pela mesma função que o app usa.
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', ub::text, true);
  eb := (laura.criar_empresa('Teste B ' || sufixo, 'teste-b-' || sufixo, '71999990002', 'Salvador', 'BA', 'Dono B'));
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', ua::text, true);
  ea := (laura.criar_empresa('Teste A ' || sufixo, 'teste-a-' || sufixo, '71999990001', 'Salvador', 'BA', 'Dono A'));

  -- Dados de B, gravados pelo servidor.
  insert into laura.clientes (empresa_id, nome, telefone) values (eb, 'Cliente B', '5571988880000') returning id into cli_b;
  insert into laura.atendimentos (empresa_id, cliente_id, data, periodo) values (eb, cli_b, current_date + 1, 'manha') returning id into at_b;
  insert into laura.conversas (empresa_id, wa_telefone) values (eb, '5571988880000') returning id into conv_b;
  insert into laura.mensagens (empresa_id, conversa_id, direcao, autor, conteudo) values (eb, conv_b, 'entrada', 'cliente', 'segredo de B');
  insert into laura.servicos (empresa_id, nome) values (eb, 'Serviço B');
  insert into laura.areas_atendimento (empresa_id, cidade) values (eb, 'Cidade B');
  insert into laura.licoes (empresa_id, situacao, resposta_ideal) values (eb, 'quando o cliente pergunta algo', 'responder com calma e clareza');
  insert into laura.lembretes (empresa_id, destinatario, motivo, enviar_em) values (eb, 'cliente', 'vespera', now() + interval '1 day');
  insert into laura.uso_ia (empresa_id, modelo) values (eb, 'teste');
  insert into laura.auditoria (empresa_id, acao) values (eb, 'teste');
  insert into laura.whatsapp_contas (empresa_id, phone_number_id, waba_id) values (eb, 'teste-' || sufixo, 'teste');

  -- Agora como o dono de A, com o papel que o navegador usa.
  perform set_config('role', 'authenticated', true);

  -- 1. Nenhuma tabela com empresa_id mostra linha de B.
  for t in select table_name from information_schema.columns
           where table_schema = 'laura' and column_name = 'empresa_id' order by 1 loop
    begin
      execute format('select count(*) from laura.%I where empresa_id = $1', t) into n using eb;
      if n > 0 then falhas := falhas || format('lê %s linha(s) de B em laura.%s', n, t); end if;
    exception when insufficient_privilege then null; -- sem acesso nenhum: ótimo
    end;
  end loop;
  select count(*) into n from laura.empresas where id = eb;
  -- O site público da empresa é aberto; o que não pode vazar são os dados de operação.

  -- 2. Não consegue mudar nem apagar dados de B.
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
  exception when others then null; end;

  -- 3. Funções que o app chama não abrem dados de B.
  if laura.pode_mexer_visita(at_b) is not null then falhas := falhas || 'pode_mexer_visita libera visita de B'::text; end if;
  begin
    perform laura.registrar_orcamento(at_b, 'aprovado', 100, null);
    falhas := falhas || 'registrar_orcamento aceita visita de B'::text;
  exception when others then null; end;
  begin
    perform laura.atualizar_status(at_b, 'finalizado', null, null, null, null);
    falhas := falhas || 'atualizar_status aceita visita de B'::text;
  exception when others then null; end;
  select count(*) into n from laura.meus_atendimentos() m where m.id = at_b;
  if n > 0 then falhas := falhas || 'meus_atendimentos mostra visita de B'::text; end if;
  select count(*) into n from laura.visitas_para_helo(current_date, current_date + 30) v where v.id = at_b;
  if n > 0 then falhas := falhas || 'visitas_para_helo mostra visita de B'::text; end if;
  if (laura.tem_laura() ->> 'empresa_id')::uuid = eb then falhas := falhas || 'tem_laura devolve empresa B'::text; end if;

  -- 4. Conferência do próprio teste: A enxerga a própria empresa (senão o teste não provaria nada).
  select count(*) into n from laura.membros where empresa_id = ea;
  if n = 0 then falhas := falhas || 'TESTE INVÁLIDO: dono A não enxerga a própria empresa'::text; end if;

  if cardinality(falhas) = 0 then
    raise exception 'ISOLAMENTO OK (nada foi gravado)';
  else
    raise exception 'VAZAMENTO: %', array_to_string(falhas, ' | ');
  end if;
end
$teste$;
