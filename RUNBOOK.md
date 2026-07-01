# RUNBOOK — SDD Frameworks Test

Execution guide, from start to finish across the seven tests. Follow this
order.

## Execution order

00-baseline → 01-openspec → 02-speckit → 03-superpowers → 04-bmad →
05-open-gsd → 06-ralph-loop

The order is not arbitrary: baseline first (needed as a reference point
before anything else), then lightest/most guided setup to most
manual/heaviest.

## Before running all seven for real

Run 00-baseline and 01-openspec first, as a pilot. They validate that the
protocol below works end to end (including filling out RESULTS.md
correctly) before scaling to the other five.

## Protocol — identical for all seven worktrees

1. `cd worktrees/XX-name` and open the harness inside that folder.
2. Install the framework, if any. Record the exact install command and
   version/commit used in SETUP.md BEFORE running anything else.
3. Point the agent at TASK.md as the task — paste the content as-is, do
   not rewrite or summarize it.
4. Let it run until it completes or gets stuck. Take notes in real time
   (not from memory afterward): what the agent asked, what it decided on
   its own without asking, which file the first line of code appeared in.
5. Fill out RESULTS.md and commit on that branch:
   `git add -A && git commit -m "result: <framework>"`.

## Notes specific to each worktree

**00-baseline** — no install. Open the bare harness, no plugin or extra
skill, and point it straight at TASK.md. The only case that skips step 2
of the protocol.

**01-openspec** — light install:
`npm install -g @fission-ai/openspec` followed by `openspec init` inside
the worktree. Flow revolves around proposal.md / specs/ / design.md /
tasks.md.

**02-speckit** — heavier install: init generates several files (spec.md,
plan.md, tasks.md, research.md, data-model.md, quickstart.md, contracts/,
constitution.md). Flow runs as sequential commands: specify → plan →
tasks → implement. Budget more setup time than the others.

**03-superpowers** — install via the official Claude Code marketplace:
`/plugin install superpowers@claude-plugins-official` from inside the
session. After that it behaves conversationally — there's no single
"run task" command, trigger it by asking it to use superpowers on the
TASK.md task. WATCH OUT: Superpowers has its own git-worktree-management
skill and may try to create a worktree from inside this worktree. Check
what it does to the folder tree before assuming it stayed clean.

**04-bmad** — has its own installer via npx, creates personas (analyst,
architect, dev, QA). Decide and record in SETUP.md whether interaction
with each persona will be manual or left to chain automatically — this
changes total session time significantly.

**05-open-gsd** — do NOT use the original repo
(gsd-build/get-shit-done, locked since May 2026 after the creator tied
the project to a crypto token and disappeared). Use the community fork
open-gsd/get-shit-done-redux instead (also mirrored at opengsd.net).
Confirm the exact install command in the fork's README at test time — do
not rely on a memorized command, since the project changed hands
recently. Explicitly record in SETUP.md: "Open GSD (community fork,
post rug-pull of the original GSD)".

**06-ralph-loop** — no traditional install. Write the loop script
yourself (`while true` calling the harness with a fixed prompt, reading
state from disk on every iteration). In this case the script itself is
the framework — paste the full script into SETUP.md.

## Cost warning

GSD and Superpowers are known to burn through tokens/plan limits fast on
long sessions. Keep some usage monitoring open during the session, don't
just check at the end of the day.

## When all seven are done

Each branch should have RESULTS.md filled out and committed. Do not
compare or consolidate results at this stage — that's the next step,
outside this runbook.
