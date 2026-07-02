<!--
SYNC IMPACT REPORT
==================
Version change: [unfilled template] → 1.0.0 (initial ratification)

Modified principles: N/A (first population of template)

Added sections:
- Core Principles (5 principles defined)
- Technology Constraints
- Development Workflow
- Governance

Removed sections: None (first ratification; all template placeholder comments removed)

Templates reviewed:
- .specify/templates/plan-template.md ✅ — "Constitution Check" gate aligns with principles defined here; no updates needed
- .specify/templates/spec-template.md ✅ — user story structure and HTML-safety FR examples consistent with Principle III; no updates needed
- .specify/templates/tasks-template.md ✅ — test-first task ordering consistent with Principle II; no updates needed
- No commands/ directory found — skipped

Follow-up TODOs: None. All placeholders resolved.
-->

# fixture-blog Constitution

## Core Principles

### I. Simplicity First

This project is a minimal test fixture, not a production application. Every design
decision MUST default to the simplest viable option. No abstraction layers, frameworks,
or dependencies may be introduced unless the feature cannot be reasonably delivered
without them. YAGNI is non-negotiable: build what is asked, nothing more.

Rationale: Complexity obscures the SDD framework evaluation signal. Excess code
creates noise that makes it harder to assess framework quality.

### II. Test-Driven Development (NON-NEGOTIABLE)

Tests MUST be written and confirmed to fail before any implementation code is
written. The Red → Green → Refactor cycle is strictly enforced. Each required
scenario in the task specification MUST have a corresponding failing test before
the implementation phase begins.

Required coverage for every feature:
- Valid creation / happy path
- Boundary conditions (e.g., edit window: inside, outside)
- Soft-delete behaviour and thread preservation
- Security scenarios (e.g., HTML/script injection in user input)

Rationale: The test harness is the primary correctness oracle for this fixture.
Passing tests are the definition of "done."

### III. Security by Design

User-supplied content MUST NOT be rendered as raw HTML. Comment text (and any
other user input) MUST be sanitized or escaped before storage and output. No
arbitrary HTML or JavaScript from untrusted sources may reach API consumers.

Input validation MUST occur at the API boundary, not deep in service logic.
Invalid or dangerous input MUST be rejected with a clear, non-leaking error response.

Rationale: HTML injection is an explicit out-of-scope-to-allow item in the task.
Failure here is a correctness failure, not a style concern.

### IV. Data Integrity

Destructive operations MUST use soft deletes: the record remains; only the
user-visible content is cleared. Thread references MUST remain intact after a
parent comment is soft-deleted so dependent entries do not become orphans.

Mutations bounded by time (e.g., edit windows) MUST enforce that window server-side,
never relying on client-supplied timestamps.

Rationale: Thread coherence and auditability are explicit requirements of this
feature. Breaking threads is a data integrity failure.

### V. Explicit Over Implicit

All decisions left unspecified in the task (character limits, edit windows, rate
limits, child-comment behaviour on parent deletion) MUST be decided, documented
in the spec as explicit assumptions, and consistently enforced in code and tests.
"Decided silently and undocumented" is not acceptable; "asked and answered in spec"
is preferred.

Rationale: The evaluation rubric for this fixture scores how the framework handles
ambiguous requirements. Silent decisions hide the decision; explicit ones expose the
framework's reasoning capability.

## Technology Constraints

- **Runtime**: Node.js, CommonJS (`require`/`module.exports`). No ESM unless the
  existing codebase switches.
- **HTTP layer**: Node.js built-in `http` module (no Express, Fastify, or similar)
  unless the feature cannot be built without one and the addition is justified in
  the spec assumptions.
- **Storage**: In-memory (plain JS arrays/objects). No database, ORM, or file
  persistence unless explicitly required by the task.
- **Testing**: Node.js built-in test runner (`node --test`). No external test
  frameworks.
- **Sanitization**: If an external library is needed for HTML sanitization, it MUST
  be the minimal dependency that satisfies the requirement. The choice MUST be
  documented as an assumption in the spec.

## Development Workflow

1. **Specify** (`/speckit-specify`): Capture requirements; resolve all ambiguous
   decisions explicitly in the Assumptions section.
2. **Plan** (`/speckit-plan`): Design data model and API contracts; verify
   Constitution Check before proceeding.
3. **Tasks** (`/speckit-tasks`): Generate dependency-ordered task list with
   test tasks preceding implementation tasks for each user story.
4. **Implement** (`/speckit-implement`): Execute tasks in order. Tests MUST fail
   before the corresponding implementation task is started.
5. **Verify**: All tests pass; no remaining TODOs; spec assumptions documented.

All PRs and reviews MUST verify compliance with the five Core Principles above.
Complexity introduced beyond Principle I MUST be justified in the plan's
Complexity Tracking table.

## Governance

This constitution supersedes all informal practices and undocumented conventions.
Any amendment requires:
1. A documented rationale (what changed and why).
2. A version bump following semantic versioning:
   - **MAJOR**: Principle removed, redefined, or made incompatible with prior work.
   - **MINOR**: New principle or section added; material guidance expanded.
   - **PATCH**: Wording clarification, typo fix, non-semantic refinement.
3. A propagation check across all `.specify/templates/` files and this document's
   Sync Impact Report comment.

Compliance reviews occur before each spec is approved and before any implementation
PR is merged.

**Version**: 1.0.0 | **Ratified**: 2026-07-02 | **Last Amended**: 2026-07-02
