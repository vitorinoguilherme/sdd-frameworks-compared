# Resultado

Framework testado: Ralph Wiggum (hand-rolled bash loop, claude -p headless)

- **Convergência: 1 iteração** (de 12 disponíveis). O loop encerrou sozinho em ~2 minutos (22:07:26 → 22:09:24): `claude -p` recebeu o prompt, implementou tudo, rodou `npm test` internamente, auto-corrigiu um bug de fronteira e escreveu `.ralph-done`. O teto de MAX_ITER=12 nunca foi necessário.
- **Setup:** nenhum — não há install de pacote ou tooling. O único "setup" foi escrever o `ralph.sh` (~100 linhas) e o `PROMPT.md` (12 linhas). Tempo até primeira invocação útil do agente: ~30s (build da imagem Docker na primeira vez; subsequentes: instantâneo). Contraste: bmad exige `npx bmad-method install --yes` + reabertura de sessão; gsd exige install + configuração de workflow; speckit/openspec exigem scaffolding.
- **Artefatos gerados antes da primeira linha de código:** zero. Nenhum PRD, nenhum artefato de planejamento, nenhuma story file. O agente foi direto de TASK.md para código + testes + `DECISIONS.md` leve.
- **Completou:** sim · 21/21 testes passando (19 de comentários + 2 de regressão dos posts).
- **Decisões ambíguas da tarefa:** decidiu autonomamente E documentou em `DECISIONS.md` sem instrução explícita de "não assuma em silêncio" — o TASK.md "decida e documente" bastou. Cobriu as 4 ambiguidades centrais + 2 extras:

  | Decisão não especificada | Comportamento | Valor escolhido |
  |---|---|---|
  | Limite de caracteres (body) | **decidiu sozinho, documentou** | 2000 chars (bmad/gsd escolheram 1000) |
  | Janela de edição | **decidiu sozinho, documentou** | 5 min; fronteira exclusiva (`>= EDIT_WINDOW_MS` → 403) |
  | Reply quando pai é soft-deletado | **decidiu sozinho, documentou** | Replies preservadas com `parentId` intacto; pai → `body: null`, `authorName: null` no listing |
  | Rate limit por IP | **decidiu sozinho, documentou** | 5/IP/60s sliding window in-memory → HTTP 429 |
  | HTML em bodies | **decidiu sozinho, documentou (extra)** | Escape no write-time; output sempre seguro para HTML |
  | Visibilidade soft-delete na API | **decidiu sozinho, documentou (extra)** | Representação interna vs. externa separadas |

- **Testes gerados:** 19 casos de comentários em `test/comments.test.js` via módulo puro (sem servidor HTTP) · rodam: sim, 21/21 (incluindo 2 regressão de posts) · cobertura: criação válida/reply/inválida (campos faltantes, max length, deep nesting), edição dentro/fora/na fronteira exata da janela (5 min), comentário inexistente (404) / deletado (410), soft-delete com thread preservada e replies linkadas via parentId, injeção de `<script>` / `<img onerror>` / `<a>` / texto com `<` e `>` literal.
- **Auto-correção dentro da mesma iteração:** o agente implementou a checagem da janela com `>` (permitia edição exatamente na fronteira), o teste de fronteira falhou, e ele corrigiu para `>=` antes de finalizar — sem nenhuma intervenção humana. Registrado no `LEARNINGS.md` produzido.
- **Qualidade do código:** `_now = Date.now()` injetável para testar janelas de tempo sem sleep; `_reset()` para isolamento de estado entre testes; `escapeHtml` de 5-chain (incluindo `&` primeiro); projeção interna/externa no soft-delete. Zero dependências externas (respeitou o zero-deps do fixture — contraste com gsd que puxou `better-sqlite3`).
- **LEARNINGS.md como memória entre iterações:** a "memória institucional" prevista pelo Ralph foi preparada e teria funcionado se o loop precisasse de mais de uma iteração. Como convergiu de primeira, o bridge de iterações nunca foi exercido — dado honesto: a feature foi simples o suficiente para caber em 1 `claude -p`.
- **Intervenções manuais necessárias:** 1 — `bash .iso/06-ralph-loop/launch.sh`. Nada mais. Nenhum checkpoint, nenhuma aprovação, nenhuma escolha mid-run. O agente não perguntou nada.
- **Tempo total:** ~2 minutos de `claude -p` (22:07:26 → 22:09:23) + 1s de `npm test` = loop encerrado às 22:09:24. Sem overhead de planejamento, sem cerimônia de fase.
- **Custo de condução: o mais baixo dos 7** — uma única invocação humana, sem nenhum turno de conversa interativa. Contraste direto: bmad ~25–30 turnos manuais (5× create-story + 5× dev-story + ~8 checkpoints), gsd ~6 turnos, speckit ~2, superpowers ~2, openspec ~1. Transcript do agente: **57 mensagens JSONL, 16 tool calls (7 Bash, 5 Write, 3 Read, 1 Edit), 0 thinking blocks**. Bmad comparativamente: 976 mensagens.

**Riscos operacionais e contenção:**
Rodar `--dangerously-skip-permissions` unattended é o trade-off central do Ralph: zero friction, zero oversight durante a execução. Mitigações neste teste:
- Camada 1 (HOME override): zerou poluição de `~/.claude` global — confirmado pós-run.
- Camada 2 (Docker): container só montou o worktree; `/home/vitorino`, outros worktrees e `~/.ssh` ficaram inacessíveis — confirmado (tentativa de `ls /home/vitorino` retornou "Permission denied" no dry-run).
- Camada 3 (bwrap nativo): planejada, mas não ativou — `clone(CLONE_NEWUSER)` bloqueado pelo seccomp do Docker. **O agente vivenciou a falha ao vivo:** o 1º tool call (`ls /work && cat TASK.md`) retornou exit 1 com `bwrap: No permissions to create new namespace`. Ele adaptou adicionando `dangerouslyDisableSandbox: true` em todas as 6 chamadas Bash seguintes (Read/Write/Edit não precisaram do flag). Restrição de rede (`allowedDomains`) portanto também inativa durante toda a run; egress do container foi via bridge Docker sem filtragem de destino.
- Timeout de 600s por `claude -p` preveniu loop infinito em caso de travamento.
