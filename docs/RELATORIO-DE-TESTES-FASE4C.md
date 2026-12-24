# Relatório de testes — Fase 4C (Formulários e Portal do cliente)

Data: 24/12/2026

| Camada | Resultado |
|---|---|
| Banco (fases 1 a 4C; novo `supabase/tests/fase4c_formularios.sql`, F00–F05) | todas passaram |
| Unidade (Vitest) | 94/94 |
| Ponta a ponta no HTML (novo `e2e-html/formularios4c.spec.ts`: modelo, preenchimento validado, convite do cliente, portal e aprovação da medição pelo cliente) | 12/12 no HTML; 12/12 com o servidor |

## O que o banco garante (testado)
- Empresas já existentes recebem o novo módulo nos perfis padrão (migração aplica a matriz).
- Modelo inválido (escolha com 1 opção, identificador repetido) é recusado; quem não tem permissão não altera modelo.
- O preenchimento recebe do servidor a cópia dos campos e a versão do modelo (o aparelho não consegue forjar).
- Envio recusado com obrigatório vazio, opção fora da lista, número em texto ou múltipla escolha inválida; envio registra data/hora; enviado é imutável; campos copiados não mudam.
- Nova versão do modelo não altera formulários já preenchidos.
- Colaborador vê só os próprios; outro colaborador não vê; cliente não vê modelos nem respostas; modelo inativo não aceita preenchimento.

## Defeito encontrado e corrigido
- Campos do construtor sem papel de grupo acessível (leitores de tela não agrupavam tipo/rótulo/obrigatório): corrigido.

## Limitações
- Sem campo de **foto** ou **assinatura** no formulário (use anexos/galeria e o PDF impresso).
- Sem lógica condicional (mostrar pergunta conforme resposta anterior) e sem cálculo entre campos.
- O portal do cliente não tem mensagens/chat; a comunicação continua por ocorrências e documentos.
