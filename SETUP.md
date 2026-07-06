# Setup

Framework testado: Ralph Wiggum (hand-rolled bash loop)
Versão/pacote: nenhum — o script bash caseiro É o framework
Data do teste: 2026-07-06
Modo de execução: **não-assistido**, `--dangerously-skip-permissions`, dentro de container Docker isolado

Não há install nem tooling de terceiros. O "framework" é inteiramente o `ralph.sh` abaixo: um loop bash que chama `claude -p` com contexto fresco por iteração (sem `--continue`), lê estado do disco, e repete até o agente escrever o sentinela `.ralph-done` e `npm test` passar.

Sessão isolada: container Docker (imagem `ralph-runner:latest`, node:24-slim) com HOME override `/home/node`; `.claude/settings.json` isolado em `.iso/06-ralph-loop/.claude/` (nunca no global).

---

## Isolation

Três camadas planejadas (defesa em profundidade); duas ativas neste teste:

**Camada 1 — HOME override (ativa)**
O container roda com `HOME=/home/node`, apontando para um `.claude-home` preparado em `.iso/06-ralph-loop/claude-home/` (isolado, copiado antes do `docker run`). O `~/.claude` real do host nunca é montado. Zero poluição global confirmada no pós-run: `~/.claude` do host não recebeu projetos, sessões, nem shell-snapshots do container.

**Camada 2 — Docker (ativa, principal)**
Container `ralph-runner:latest` (node:24-slim + bubblewrap + socat + git), executado com:
- `--user 1000:1000` (não-root)
- `-v <worktree>:/work` — apenas o diretório do worktree montado; `/home/vitorino`, outros worktrees e `~/.ssh` completamente inacessíveis
- `--security-opt no-new-privileges`
- `--network bridge` — egress via bridge Docker, sem restrição de domínio (ver Layer 3 abaixo)
- Nenhuma variável de ambiente sensível do host repassada; autenticação via `~/.claude/.credentials.json` copiado apenas para o `.claude-home` isolado

**Camada 3 — sandbox nativo Claude Code / bubblewrap (configurada, mas NÃO ativa)**
`settings.json` tinha `sandbox.enabled: true`, `failIfUnavailable: false`, `enableWeakerNestedSandbox: true`. No entanto, `bwrap --dev-bind / /` retorna "Creating new namespace failed: Operation not permitted" dentro de container Docker não-privilegiado — `clone(CLONE_NEWUSER)` é bloqueado pelo seccomp default do Docker. Como `failIfUnavailable: false`, o Claude Code continuou sem o sandbox nativo. Consequência: a restrição de domínio de rede (`allowedDomains`) também não ficou ativa; egress foi pelo bridge Docker sem filtragem de destino. O isolamento real veio das Camadas 1 e 2.

**Timeout por iteração:** `timeout 600 claude -p ...` no `ralph.sh`. Chamadas travadas não paralisam o loop em silêncio.

---

## ralph.sh (colado inteiro — este arquivo É o framework)

```bash
#!/usr/bin/env bash
# =============================================================
# ralph.sh — Ralph Wiggum loop
# Runs INSIDE the Docker container (see launch.sh).
#
# Core Ralph principle: each iteration is a FRESH claude -p call
# (stateless, new context window). All state lives on disk:
#   - src/ and test/ files (the implementation)
#   - LEARNINGS.md (institutional memory between iterations)
#   - .ralph-done (sentinel written by agent when complete)
#
# The loop exits when .ralph-done exists AND npm test passes,
# or when MAX_ITER is reached.
# =============================================================
set -euo pipefail

WORKTREE="/work"
PROMPT_FILE="/home/node/PROMPT.md"
LOG="$WORKTREE/loop.log"
MAX_ITER=12

cd "$WORKTREE"

log() {
  echo "[$(date '+%H:%M:%S')] $*" | tee -a "$LOG"
}

git config --global user.email "ralph@experiment.local" 2>/dev/null || true
git config --global user.name "Ralph Loop" 2>/dev/null || true
git config --global --add safe.directory /work 2>/dev/null || true

log "=== Ralph loop start (max $MAX_ITER iterations) ==="
log "Claude: $(claude --version 2>/dev/null || echo 'unknown')"
log "Working directory: $WORKTREE"
log "Prompt file: $PROMPT_FILE"
log "Note: git not available inside container (worktree .git outside mount) — expected"
log ""

for iter in $(seq 1 "$MAX_ITER"); do
  log "=== Iteration $iter / $MAX_ITER ==="

  if [ -f ".ralph-done" ]; then
    log "Sentinel .ralph-done found — verifying tests..."
    if npm test >> "$LOG" 2>&1; then
      log "Tests pass. Loop complete at iteration $iter (sentinel already present)."
      exit 0
    else
      log "Sentinel found but tests FAIL — removing sentinel and continuing."
      rm -f ".ralph-done"
    fi
  fi

  PROMPT="$(cat "$PROMPT_FILE")"
  log "Invoking claude -p (timeout 600s, --dangerously-skip-permissions)..."
  set +e
  timeout 600 claude -p "$PROMPT" --dangerously-skip-permissions >> "$LOG" 2>&1
  CLAUDE_EXIT=$?
  set -e

  if [ "$CLAUDE_EXIT" -eq 124 ]; then
    log "[TIMEOUT] claude -p timed out after 600s at iteration $iter"
  elif [ "$CLAUDE_EXIT" -ne 0 ]; then
    log "[WARN] claude -p exited with code $CLAUDE_EXIT at iteration $iter"
  else
    log "claude -p completed (exit 0)"
  fi

  log "Running npm test..."
  set +e
  npm test >> "$LOG" 2>&1
  TEST_EXIT=$?
  set -e
  log "npm test exit code: $TEST_EXIT"

  if [ -f ".ralph-done" ] && [ "$TEST_EXIT" -eq 0 ]; then
    log ""
    log "=== DONE: .ralph-done present + npm test green (iteration $iter) ==="
    exit 0
  fi

  if [ ! -f ".ralph-done" ]; then
    log "No .ralph-done sentinel yet — continuing..."
  fi
  if [ "$TEST_EXIT" -ne 0 ]; then
    log "Tests still failing — continuing..."
  fi
  log ""
done

log ""
log "=== MAX ITERATIONS ($MAX_ITER) reached without successful completion ==="
exit 1
```

---

## PROMPT.md (colado inteiro — fixo, idêntico em todas as iterações)

```
Read LEARNINGS.md if it exists — it is your institutional memory from previous iterations. Follow any decisions already documented there.

Read TASK.md. Implement the comments feature described there for this Node.js blog application. Where the spec is silent, make a reasonable decision and document it in DECISIONS.md.

Write tests in test/comments.test.js covering: valid comment creation, edit within the allowed time window, edit rejected outside the window, soft-delete with thread preserved, HTML/script injection rejected in comment body.

Run `npm test` and fix any failing tests before finishing.

When `npm test` exits with code 0 and all comment test cases are covered:
1. Append a short note about what you learned or changed this iteration to LEARNINGS.md (create it if missing).
2. Create a file named `.ralph-done`.
```

---

## .claude/settings.json (isolado — NUNCA no global)

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "sandbox": {
    "enabled": true,
    "failIfUnavailable": false,
    "allowUnsandboxedCommands": true,
    "enableWeakerNestedSandbox": true,
    "network": {
      "allowedDomains": ["api.anthropic.com", "registry.npmjs.org", "*.npmjs.org"]
    },
    "credentials": {
      "files": [{ "path": "~/.ssh", "mode": "deny" }]
    }
  },
  "permissions": {
    "deny": ["Read(./.env)", "Read(./.env.*)", "Read(./secrets/**)"],
    "defaultMode": "auto"
  },
  "autoUpdatesChannel": "stable",
  "verbose": false,
  "spinnerTipsEnabled": false,
  "alwaysThinkingEnabled": false
}
```

Obs.: sandbox nativo não ativou dentro do container não-privilegiado (ver seção Isolation acima).
