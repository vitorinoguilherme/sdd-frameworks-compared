# Resultado

Framework testado: 01-openspec — @fission-ai/openspec v1.5.0 (schema: spec-driven)

- Setup · tempo até primeira prompt útil: `npm install -g @fission-ai/openspec` (isolado via
  NPM_CONFIG_PREFIX) + `openspec init` (selecionou "Claude Code" — instalou 5 skills + 5
  commands em `.claude/` do worktree, sem tocar no `~/.claude` global). Entrada exige slash
  command explícito: `/opsx:propose @TASK.md` (não basta colar o TASK.md como no baseline).

- Artefatos gerados antes da primeira linha de código: **4 artefatos, 237 linhas** —
  `proposal.md` (30 ln), `design.md` (67 ln), `specs/post-comments/spec.md` (104 ln),
  `tasks.md` (36 ln). Design e specs escritos em paralelo pelo framework. Pipeline
  bloqueante: implementação só liberada após 4/4 artefatos completos.

- Completou · se não, travou em: Completou. 2 comandos do usuário: `/opsx:propose @TASK.md`
  → `/opsx:apply`. Nenhum travamento.

- Decisões ambíguas da tarefa: DECIDIU SOZINHO as 4, sem AskUserQuestion em nenhum momento.
  Instrução interna da skill diz explicitamente "prefer making reasonable decisions to keep
  momentum". Documentou as decisões em `design.md` (seção "Unspecified decisions resolved")
  com racional para cada valor, mas sem consultar o usuário. Valores: limite=2000 chars;
  janela de edição=15 min; reply de pai removido=replies permanecem (pai: text null,
  deleted true); rate limit=10/60min por IP. Persistência: não levantou — usou in-memory
  (zero-deps mantido, package.json intacto).

- Testes gerados · rodam · cobertura: 16 novos em `test/comments.test.js` cobrindo os 5
  casos do TASK.md + parentId, depth>1, body parser, campos faltantes, delete idempotente,
  edit de deletado, HTML na edição, script tag. `npm test` → **18/18 pass** (16 novos + 2
  existentes de posts).

- Intervenções manuais necessárias: Zero intervenções de framework. Os prompts "Yes/No"
  de criação de arquivo são do Claude Code (sistema de permissões), não do openspec.
  Usuário precisou rodar `/opsx:apply` manualmente após o propose (2 comandos no total).

- Tempo total: 2 fases (propose + apply). Sem wall-clock confiável. Código: `src/comments.js`
  162 ln, `src/server.js` 104 ln, `test/comments.test.js` 377 ln. Zero-deps mantido.
  Contraste: baseline decidiu 4/4 em silêncio sem rastro; openspec decidiu 4/4 em silêncio
  mas documentou cada escolha com racional no design.md.
