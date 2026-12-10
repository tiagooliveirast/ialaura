# Testes da IA Laura

Todo PR passa por três conferências antes de ir para a `main`.

## 1. Automáticos (rodam sozinhos no GitHub a cada PR)
- `pnpm typecheck` — tipos do TypeScript.
- `pnpm test` — testes de unidade (Vitest). Ficam ao lado do código, em `*.test.ts`.

## 2. Isolamento entre empresas (banco)
`supabase/tests/isolamento.sql` cria duas empresas de mentira, entra como o dono de uma e tenta ler,
mudar e apagar os dados da outra por todas as tabelas do schema `laura` e pelas funções do app.
O bloco sempre termina em erro de propósito, então **nada fica gravado**. A mensagem final é
`ISOLAMENTO OK` ou `VAZAMENTO: ...` com cada problema.
Rodar no SQL Editor do Supabase sempre que um PR mexer em tabela, policy ou função.
Ao criar tabela nova com `empresa_id`, ela entra no teste sozinha; função nova que recebe id de
visita, cliente ou empresa precisa de uma linha nova no bloco 3.

## 3. Telas (celular e web)
`scripts/checar-layout.js` roda na página aberta e diz `LAYOUT OK` ou o que estoura a tela.
Conferir cada tela tocada pelo PR, na prévia da Vercel, nas larguras 360, 440 (iPhone 17 Pro Max),
768 e 1280. Nada pode passar da borda, estourar o campo ou fazer a página rolar para o lado.
