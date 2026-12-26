-- Parceiro: atende em campo sem ser contratado. Só recebe o que o escritório passar e não abre vagas para a Laura.
-- Só acrescenta colunas; ninguém é parceiro até o dono marcar.
alter table laura.membros add column if not exists parceiro boolean not null default false;
-- Aparelhos que a pessoa atende. Vazio = todos.
alter table laura.membros add column if not exists aparelhos text[] not null default '{}'
  check (aparelhos <@ array['geladeira', 'lavadora', 'fogao', 'ar_condicionado', 'outro']);

-- Visita lançada pelo escritório: qual aparelho e de onde o cliente veio.
alter table laura.atendimentos add column if not exists aparelho text
  check (aparelho in ('geladeira', 'lavadora', 'fogao', 'ar_condicionado', 'outro'));
alter table laura.atendimentos add column if not exists canal text
  check (canal in ('instagram', 'telefone', 'whatsapp', 'indicacao', 'google', 'outro'));

-- Vagas que a Laura oferece: conta só quem é da casa, e visita de parceiro não ocupa vaga da equipe.
create or replace function laura.vagas_livres(p_empresa uuid, p_data date, p_periodo laura.periodo)
returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0,
    (select e.vagas_por_periodo from laura.empresas e where e.id = p_empresa)
    * greatest(1, (select count(*)::int from laura.membros m
                   where m.empresa_id = p_empresa and m.atende and m.ativo and not m.parceiro))
    - (select count(*)::int from laura.atendimentos a
         left join laura.membros t on t.id = a.tecnico_id
       where a.empresa_id = p_empresa and a.data = p_data and a.periodo = p_periodo
         and a.status not in ('cancelado', 'nao_compareceu')
         and not coalesce(t.parceiro, false))
  )
$$;
