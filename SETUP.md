# Setup

Framework testado: Open GSD (community fork, post rug-pull of the original GSD)
Pacote: @opengsd/gsd-core (antes chamado @opengsd/get-shit-done-redux — renomeado)
Versão: v1.6.0
Data do setup: 2026-06-30

## Notas de instalação

Instalação em ambiente ISOLADO — não polui ~/.claude global nem outras sessões.

O instalador hardcoda caminhos $HOME/.claude/... nas skills, então o isolamento
usa override de HOME (não CLAUDE_CONFIG_DIR):

    SANDBOX=$HOME/dev/ia/test-sdd-comments/.gsd-iso/05-open-gsd
    HOME=$SANDBOX npx @opengsd/gsd-core@latest

Resultado: 69 skills + hooks + gsd-core ficam em $SANDBOX/.claude, invisíveis
para sessões normais do Claude Code.

A pasta .gsd-iso/ está no .git/info/exclude do repositório (não aparece em
git status).

## Como abrir o Claude Code com open-gsd

Dentro de worktrees/05-open-gsd:

    SANDBOX=$HOME/dev/ia/test-sdd-comments/.gsd-iso/05-open-gsd
    HOME=$SANDBOX claude

Com HOME apontando pro sandbox, o Claude Code carrega as skills e hooks do
open-gsd. Após iniciar, rodar /gsd-new-project para começar o teste.

## Sessões sem open-gsd (outros worktrees)

Abrir normalmente: `claude` (sem prefixo HOME). As skills do open-gsd não
serão carregadas.
