# fixture-blog

Aplicação mínima de blog usada como ponto de partida idêntico para testar
frameworks de Spec-Driven Development. Não é um projeto real — é só código
existente o suficiente para um agente explorar convenções antes de adicionar
uma feature nova.

Rotas:
- GET /posts            -> lista de posts
- GET /posts/:id         -> um post específico (404 se não existir)

Rodar: npm start
Testar: npm test
