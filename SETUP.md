# Setup

Framework testado: Open GSD (community fork, post rug-pull of the original GSD)
Pacote: @opengsd/gsd-core (antes chamado @opengsd/get-shit-done-redux — renomeado)
Versão: v1.6.0
Data do setup: 2026-06-30

## Instalação isolada

Instalado em ambiente ISOLADO — não polui ~/.claude global nem outras sessões.

O instalador hardcoda caminhos $HOME/.claude/... nas skills, então o isolamento
usa override de HOME. Adicionalmente, as ferramentas gerenciadas pelo mise (node)
precisam de env vars extras para apontar ao diretório de dados real do mise:

    SANDBOX=$HOME/dev/ia/test-sdd-comments/.gsd-iso/05-open-gsd
    HOME=$SANDBOX \
      MISE_DATA_DIR=/home/vitorino/.local/share/mise \
      MISE_GLOBAL_CONFIG_FILE=/home/vitorino/.config/mise/config.toml \
      DISABLE_AUTOUPDATER=1 \
      npx @opengsd/gsd-core@latest

Resultado: 69 skills + hooks + gsd-core ficam em $SANDBOX/.claude, invisíveis
para sessões normais do Claude Code.

A pasta .gsd-iso/ está no .git/info/exclude do repositório (não aparece em
git status).

## Como abrir o Claude Code com open-gsd

Usar o launcher que encapsula todas as env vars necessárias:

    cd worktrees/05-open-gsd
    ../../.gsd-iso/05-open-gsd/launch.sh

Conteúdo do launcher ($SANDBOX/launch.sh):

    #!/usr/bin/env bash
    export HOME="/home/vitorino/dev/ia/test-sdd-comments/.gsd-iso/05-open-gsd"
    export MISE_DATA_DIR="/home/vitorino/.local/share/mise"
    export MISE_GLOBAL_CONFIG_FILE="/home/vitorino/.config/mise/config.toml"
    export DISABLE_AUTOUPDATER=1
    exec claude "$@"

Após iniciar, rodar /gsd-new-project para começar o teste.

## Sessões sem open-gsd (outros worktrees)

Abrir normalmente: `claude` (sem launcher). As skills do open-gsd não serão
carregadas e ~/.claude global permanece limpo.
