# Resultado

Framework testado: Open GSD (community fork) — @opengsd/gsd-core v1.6.0

- Setup · tempo até primeira prompt útil: Não isolável por projeto — instala global
  em ~/.claude com paths hardcoded; rodei num HOME descartável só pro worktree.
  Primeira prompt útil logo no boot (pergunta se queria mapear a codebase antes).
- Artefatos gerados antes da primeira linha de código: 12 — 7 docs de codebase map
  (.planning/codebase/: STACK, INTEGRATIONS, ARCHITECTURE, STRUCTURE, CONVENTIONS,
  TESTING, CONCERNS) + PROJECT.md + config.json + REQUIREMENTS.md + ROADMAP.md +
  .claude/CLAUDE.md. (1663 linhas de artefato contra 381 de código — ~4,4x.)
- Completou · se não, travou em: Completou as 3 fases. Não travou.
- Decisões ambíguas da tarefa: PERGUNTOU as 4, com default recomendado, e ainda
  levantou 1 fora da tarefa (persistência). Valores: limite=1000 chars; janela de
  edição=15 min; reply de pai removido=placeholder (preserva a thread); rate
  limit=5/10min por IP.
- Testes gerados · rodam · cobertura: 5 novos em test/comments.test.js (TEST-01..05)
  cobrindo os 5 casos do TASK.md (criação válida, edição dentro/fora da janela,
  soft-delete com thread preservada, injeção de HTML/script). npm test → 7/7 pass
  (5 novos + 2 existentes intactos).
- Intervenções manuais necessárias: Zero. O único ajuste (config.json gravado no
  diretório errado) foi detectado e corrigido pelo próprio framework.
- Tempo total: Wall-clock não é medida confiável — a run foi feita de forma
  intercalada (outras tarefas entre as fases). Compute instrumentado dos 6 subagentes
  de plan-check/execução: ~26 min (não cobre mapeamento nem geração de specs).
  Distribuição: Phase 1 plan-checker 5m17s + executor 5m08s; Phase 2 2m23s + 3m09s;
  Phase 3 7m10s + 2m57s. ~19 commits gsd na branch. Nota: usou better-sqlite3
  (dep externa) em vez do node:sqlite nativo do Node 24, quebrando a convenção
  zero-deps do fixture.
