-- Conversas e clientes gravados sem o nono dígito passam ao formato do cadastro (mesma regra de telefoneDoWhatsapp).
-- Só UPDATE filtrado. Se já existir o número completo na mesma empresa, a linha antiga fica como está.
-- Em 25/12/2026: 2 conversas, nenhuma repetida, nenhum cliente.
update laura.conversas a
   set wa_telefone = left(a.wa_telefone, 4) || '9' || substr(a.wa_telefone, 5)
 where a.wa_telefone ~ '^55\d{2}[6-9]\d{7}$'
   and not exists (select 1 from laura.conversas b
                    where b.empresa_id = a.empresa_id
                      and b.wa_telefone = left(a.wa_telefone, 4) || '9' || substr(a.wa_telefone, 5));

update laura.clientes a
   set telefone = left(a.telefone, 4) || '9' || substr(a.telefone, 5)
 where a.telefone ~ '^55\d{2}[6-9]\d{7}$'
   and not exists (select 1 from laura.clientes b
                    where b.empresa_id = a.empresa_id
                      and b.telefone = left(a.telefone, 4) || '9' || substr(a.telefone, 5));
