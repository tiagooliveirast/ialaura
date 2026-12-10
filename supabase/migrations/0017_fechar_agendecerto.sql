-- Etapa 9: fecha o acesso de fora ao schema antigo agendecerto (o AgendeCerto virou a IA Laura, schema laura).
-- Situação em 10/12/2026: 1 empresa, 0 atendimentos, 0 envios, 0 WhatsApp ligado; nada fora do schema usa as funções
-- (nenhum gatilho de outro schema, nenhuma linha deste repositório). Mesmo assim, sem DROP: só tira permissões
-- e pausa a rotina. Tudo volta com o bloco "Para desfazer" no fim.
--
-- Antes: o anon (qualquer pessoa sem login, com a chave pública) podia executar eh_admin, eh_dono, painel_tv,
-- pesquisa_publica, pode_gerir, responder_pesquisa, site_publico e outras, e ler a tabela precos.

revoke usage on schema agendecerto from anon, authenticated;
revoke execute on all functions in schema agendecerto from public, anon, authenticated;
revoke all on all tables in schema agendecerto from anon, authenticated;
alter default privileges in schema agendecerto revoke execute on functions from public, anon, authenticated;

-- A rotina antiga chamava a função ac-rotina a cada 15 minutos para um sistema sem uso. Só pausa (não apaga).
select cron.alter_job(job_id := jobid, active := false) from cron.job where jobname = 'agendecerto-rotina';

-- Para desfazer:
--   grant usage on schema agendecerto to anon, authenticated;
--   grant execute on all functions in schema agendecerto to anon, authenticated;
--   grant select on agendecerto.precos to anon, authenticated;  -- e os grants de tabela que existiam
--   select cron.alter_job(job_id := jobid, active := true) from cron.job where jobname = 'agendecerto-rotina';
