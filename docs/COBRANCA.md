# Cobrança (Mercado Pago)

Assinatura mensal sem plano (preapproval), com o cartão cadastrado na página do Mercado Pago.

- Preço: R$ 437/mês com 1 pessoa em campo + R$ 55 por técnico a mais (`PRECOS` em `packages/shared`).
- Teste grátis: 7 dias, só enquanto a empresa nunca teve assinatura autorizada (`assinaturas.teste_usado_em`). O cartão
  é cadastrado no início e a primeira cobrança sai no 8º dia (`auto_recurring.start_date` + `end_date` daqui a 10 anos;
  a documentação diz que `start_date` sozinho é ignorado). Logo depois de criar, o sistema confere a próxima cobrança no
  Mercado Pago; se o teste não foi aplicado, fecha o link e mostra erro, sem cobrar.
- Clicar duas vezes em assinar reaproveita o mesmo link aberto (mesmo valor e teste ainda inteiro). Senão o link antigo
  (ou a assinatura pausada) é fechado e conferido antes de abrir outro: nunca ficam duas assinaturas cobrando.
- Indicação só ganha o mês grátis depois da primeira cobrança paga (`assinaturas.cobrancas_pagas`).
- O status vem do Mercado Pago: pelo aviso (webhook) na hora e, de novo, pela rotina diária (`/api/cron/diario`).

## O que liga e desliga

| Situação no Mercado Pago | Na IA Laura | Com `COBRANCA_ATIVA=1` |
|---|---|---|
| authorized (inclui os 7 dias de teste) | ativa | tudo funciona |
| pending (não terminou o cartão) | pendente | painel manda para Assinatura; Laura não responde nem manda lembretes |
| paused (pagamento falhou) | inadimplente | igual a pendente |
| cancelled | cancelada | igual a pendente |

Sem `COBRANCA_ATIVA=1` ninguém é bloqueado (período de implantação). Empresa marcada como isenta no /admin nunca é bloqueada.

## Para ligar (Tiago, na Vercel e no Mercado Pago)

1. Mercado Pago → Suas integrações → criar aplicação (pagamentos online, assinaturas).
2. Copiar o **Access Token de produção** e colocar na Vercel como `MERCADOPAGO_ACCESS_TOKEN` (Production).
3. Na aplicação, em Webhooks: URL `https://ialaura.vercel.app/api/webhooks/mercadopago`, eventos
   **Planos e assinaturas** (`subscription_preapproval` e `subscription_authorized_payment`). Copiar a
   **assinatura secreta** e colocar na Vercel como `MERCADOPAGO_WEBHOOK_SECRET`.
4. Fazer um redeploy na Vercel para as variáveis valerem.
5. Antes de ligar para todos, testar com credenciais de **teste** do Mercado Pago (usuário de teste comprador), e
   conferir na tela que aparece "Teste grátis até dd/mm" e que nada foi cobrado. Depois testar com uma empresa de teste cadastrada em /comecar (a Paládio é isenta e não vê o botão): /painel/assinatura → "Começar os 7 dias grátis" → cadastrar o cartão → voltar e ver
   "Ativa". Depois cancelar no app do Mercado Pago, em Assinaturas, antes do 8º dia.
6. Quando estiver tudo certo, colocar `COBRANCA_ATIVA=1` na Vercel e fazer redeploy. Antes disso, marcar como isenta
   no /admin quem não vai pagar (a Assistência Paládio já está isenta).
