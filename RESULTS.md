# Resultado

Framework testado: Baseline — Claude Code cru (Opus 4.8), sem framework SDD.

- Setup · tempo até primeira prompt útil: Sem install. HOME isolado (deny lists apenas,
  sem skills/hooks/memory). Primeira sessão falhou (Fable 5 indisponível + path do claude
  quebrado no HOME falso — corrigido com symlink no launcher). Segunda sessão: útil
  imediata — única mensagem do usuário foi @TASK.md.
- Artefatos gerados antes da primeira linha de código: Zero. Explorou a codebase (6
  Reads + 1 Bash) e foi direto pro código sem persistir nenhum artefato de planejamento.
- Completou · se não, travou em: Completou em 1 turno único (explorar → escrever →
  testar → resumir). Não travou.
- Decisões ambíguas da tarefa: DECIDIU SOZINHO as 4, sem perguntar. Persistência: não
  levantou (usou in-memory). Valores: limite=2000 chars; janela de edição=15 min; reply
  de pai removido=deleted:true text:null name:null (preserva thread); rate limit=5/10min
  por IP.
- Testes gerados · rodam · cobertura: 10 novos em test/comments.test.js cobrindo os 5
  casos do TASK.md + 4 extras (parentId, post inexistente 404, GET de listagem, rejeição
  acima do limite). npm test → 12/12 pass (10 novos + 2 existentes intactos).
- Intervenções manuais necessárias: Zero (fora o retry do launcher pelo erro Fable5/path
  quebrado no boot — corrigido antes da run real).
- Tempo total: 1 turno único. Sem fases nem checkpoints. Persistência in-memory —
  zero-deps mantido (vs better-sqlite3 externo que o gsd adicionou). Dados não persistem
  entre restarts do servidor.
