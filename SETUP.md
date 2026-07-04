# Setup

Framework testado: BMAD-METHOD (bmad-method v6.9.0)
Comando de instalação: `npx bmad-method install --yes --directory . --modules bmm --tools claude-code` (rodado de dentro da sessão isolada)
Versão/commit: v6.9.0 — módulos `core` + `bmm`, ide `claude-code`, 46 skills instaladas em `.claude/skills/`
Data do teste: 2026-07-02 (install + planning) / 2026-07-03 (implementação)
Configuração: `user_name: Vitorino`, `communication_language: English`, `document_output_language: English`
Sessão isolada: `HOME` override para `.iso/04-bmad/`, npm cache isolado, `DISABLE_AUTOUPDATER=1`
Obs.: script `_bmad/scripts/resolve_customization.py` requer Python 3.11+ (módulo `tomllib`); falhou em todas as ativações e foi resolvido manualmente pelo agente via fallback documentado no SKILL.md — não bloqueou nenhuma etapa.
