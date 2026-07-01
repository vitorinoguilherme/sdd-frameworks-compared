# Tarefa de teste — SDD Frameworks (Comentários)

Adicionar um sistema de comentários a esta aplicação de blog, anexado a
cada post.

Escopo:
- Criar comentário: nome, texto, vinculado a um post e, opcionalmente,
  a um comentário pai (thread de 1 nível, sem aninhamento profundo).
- Editar comentário: dentro de uma janela de tempo; comentário editado
  deve indicar visualmente "(editado)".
- Remover comentário: soft delete — texto some da resposta da API, mas a
  entrada permanece para a thread não quebrar.
- O conteúdo dos posts já vem como HTML (campo contentHtml). O texto do
  comentário NÃO pode permitir HTML/script arbitrário ao ser renderizado.

Fora de escopo (não implementar): notificações de resposta, likes/votos,
moderação automática, menções, autenticação de usuário.

Requisitos não especificados de propósito — decida e documente a decisão:
- Limite de caracteres do comentário.
- Janela de tempo permitida para edição.
- O que acontece com as respostas quando o comentário pai é removido.
- Rate limit de comentários por IP em um intervalo de tempo.

Entregar com testes cobrindo: criação válida, edição dentro/fora da janela,
remoção com thread preservada, tentativa de injeção de HTML/script no
corpo do comentário.
