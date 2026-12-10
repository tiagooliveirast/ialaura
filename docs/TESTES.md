# Testes da IA Laura

Todo PR passa por três conferências antes de ir para a `main`, e depois por uma revisão separada
("como outra pessoa") olhando segurança entre empresas, erros e telas.

## 1. Automáticos (rodam sozinhos no GitHub a cada PR)
- `pnpm typecheck`: tipos do TypeScript.
- `pnpm test`: testes de unidade (Vitest), ao lado do código em `*.test.ts`.

## 2. Isolamento entre empresas (banco)
`supabase/scripts/isolamento.sql` cria duas empresas de mentira, entra como o dono de A e tenta:
ler dados de B em **todas** as tabelas do schema `laura` e o cadastro da empresa B; alterar, apagar e
criar dados dentro de B; se colocar como membro de B; mover um registro próprio para B; e usar as funções
do app com uma visita de B (com técnico). Também confere que o anônimo não entra no schema e que só as
funções da lista aprovada estão liberadas para o navegador.

O bloco sempre termina em erro de propósito, então **nada fica gravado**. A mensagem final é
`ISOLAMENTO OK` ou `PROBLEMAS: ...`.

Rodar no SQL Editor do Supabase sempre que um PR mexer em tabela, policy ou função. Regras:
- Tabela nova com `empresa_id`: acrescente um insert de B no arquivo. Se esquecer, o teste acusa
  `TESTE INCOMPLETO`.
- Função nova liberada para `authenticated`: o teste acusa até ela entrar na lista `liberadas` e ganhar
  uma conferência no bloco 3.
- Fica em `supabase/scripts/` (e não em `supabase/tests/`, que é do pgTAP).

## 3. Telas (celular e web)
`scripts/checar-layout.js` roda na página aberta e diz `LAYOUT OK` ou o que estoura: página que rola
para o lado, elemento passando da borda, texto saindo da caixa (largura e altura fixa). Ignora o que é
escondido ou cortado de propósito (menu fechado, reticências, área que rola).
Conferir cada tela tocada pelo PR, na prévia da Vercel, nas larguras 360, 440 (iPhone 17 Pro Max), 768
e 1280, pelo modo dispositivo do DevTools ou pelo navegador automatizado.
