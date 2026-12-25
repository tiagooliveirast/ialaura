-- Fecha o acesso SEM LOGIN ao schema antigo agendecerto e pausa a rotina que não tem mais uso.
-- Não mexe no acesso de quem está logado: as policies "ac_publico_dono" e "ac_privado_dono" de storage.objects
-- chamam agendecerto.objeto_da_empresa. Tirar esse acesso faria falhar o envio de arquivos de todos os
-- usuários da Helô. Para fechar também o logado, essas duas policies precisam sair antes.
-- Nada é apagado.

revoke usage on schema agendecerto from anon;

select cron.alter_job(job_id := jobid, active := false) from cron.job where jobname = 'agendecerto-rotina';

-- Para desfazer:
--   grant usage on schema agendecerto to anon;
--   select cron.alter_job(job_id := jobid, active := true) from cron.job where jobname = 'agendecerto-rotina';
