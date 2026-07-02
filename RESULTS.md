# Resultado

Framework testado: **Spec Kit v0.12.3** (GitHub, `specify-cli`, instalado via `uv tool install`)

Setup: `specify init . --here --integration claude` scaffolda `.specify/` + `.claude/skills/` + `specs/`; tempo até primeira prompt útil (~2 min com install uv)

Artefatos gerados antes da primeira linha de código: **9 documentos, 1254 linhas**
- `constitution.md` (137 ln) — princípios do projeto (gerado em `/speckit-constitution`)
- `spec.md` (207 ln) — especificação de negócio completa (gerado em `/speckit-specify`)
- `checklists/requirements.md` (43 ln) — validação automática da spec
- `plan.md` (89 ln) — plano técnico com Constitution Check (gerado em `/speckit-plan`)
- `research.md` (114 ln) — 5 decisões de implementação documentadas com alternativas consideradas
- `data-model.md` (99 ln) — entidade Comment, invariantes, state transitions
- `quickstart.md` (136 ln) — guia de validação manual com curls prontos
- `contracts/comments-api.md` (241 ln) — contrato HTTP completo com exemplos de request/response
- `tasks.md` (188 ln) — 15 tarefas TDD ordenadas por user story, com checkpoints

Completou: **sim** — 19/19 testes passando (`npm test`), zero deps externas

Decisões ambíguas da tarefa:
- Limite de caracteres: **decidiu sozinho** → 2000 chars (Assumption no spec.md)
- Janela de edição: **decidiu sozinho** → 15 min (Assumption no spec.md)
- Reply quando pai é removido: **decidiu sozinho** → tombstone, replies ficam visíveis (Assumption no spec.md)
- Rate limit por IP: **decidiu sozinho** → 5 por IP por **60 segundos** (único framework a usar segundos em vez de minutos)

Observação: `/speckit-clarify` perguntou 3 coisas, mas **nenhuma** das 4 ambiguidades do TASK.md — perguntou sobre ambiguidades que o próprio specify criou (endpoint pattern, authorName no tombstone, formato de ID).

Testes gerados: **17 novos** (10 US1 + 4 US2 + 3 US3) · rodam: **sim** · cobertura: criação, reply, sanitização de texto e de nome, post inexistente, char limit, depth > 1, rate limit, listagem ordenada, edit dentro/fora de janela, HTML no edit, edit em deletado, soft-delete com tombstone, thread após delete do pai, double-delete

Intervenções manuais necessárias:
- Responder 3 perguntas do `/speckit-clarify` (endpoint pattern, tombstone scope, ID format)
- `specify init --force` necessário em diretório não-vazio

Tempo total: ~40 min (install + constitution + specify + clarify + plan + tasks + implement)
