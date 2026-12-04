<!--
Sync Impact Report:
- Version change: 1.1.0 -> 1.1.1 (PATCH: clarified Principle II to permit additive exposure of an existing model column via an existing API endpoint)
- Modified principles: II. Shell-Only Customization (clarification)
- Added sections: none
- Removed sections: none
- Follow-up TODOs: none
-->

# Fei Wiki (Outline Personal Fork) Constitution

## Core Principles

### I. User Experience Supreme (NON-NEGOTIABLE)
Personal user experience is the supreme principle and primary driver of the entire project—never an afterthought or secondary goal. Every layout, interaction, visual detail, and architectural trade-off MUST serve effortless reading, intuitive navigation, aesthetic harmony, and zero-friction flow. Convenience of implementation MUST NEVER override user experience; anything that feels awkward, noisy, cluttered, or visually off MUST be rejected or refined, and all commercial SaaS, billing, upsell, and multi-user collaboration clutter MUST be omitted from primary views.

### II. Shell-Only Customization
All layout, navigation, and presentation changes MUST stay in the frontend UI shell (`app/` components, hooks, and scenes). Developers MUST NOT alter backend database schemas (`server/models/`), core API contracts, or the ProseMirror editor core (`app/editor/`, `shared/editor/`), ensuring 100% compatibility with native reading, in-place editing, and search. The single permitted exception is additively exposing an already-existing model column through an existing API endpoint (no schema change, no change to existing request/response behavior) when an approved spec requires it.

### III. Three-Tier Knowledge Architecture
Information architecture MUST map directly onto existing Outline entities without introducing a separate content store: Collections represent top-level Domains, depth-1 documents represent Categories, depth-2 documents represent Knowledge Unit cards, and depth-3+ documents form the internal unit tree. Inside a Knowledge Unit view, the left sidebar MUST isolate and display only that unit's internal document tree alongside an in-page heading TOC.

### IV. Minimalist & Prototype-Aligned UI
Visual hierarchy and interactions MUST match the agreed interactive prototype: remove redundant labels, default document icons, and placeholder/dev hints; support full-width responsive card grids, subtle low-saturation active indicators, right-aligned tree collapse toggles, and clickable hyperlink breadcrumbs across every hierarchy level.

### V. Simplicity & Branch Discipline
The `main` branch MUST remain a clean mirror of upstream Outline, while all personal customizations MUST live on the `custom` branch. Implementations MUST follow the minimal sufficient design principle—avoid speculative abstractions, backward-compatibility shims, or defensive complexity for multi-user/commercial edge cases that do not apply to personal use.

## Technical Boundaries

- **Stack**: Retain Outline's existing stack (React, TypeScript, MobX, Styled Components, Koa, PostgreSQL, Redis).
- **Code Quality**: Follow repository `AGENTS.md` conventions—strict TypeScript (no `any`), early returns, named exports for new components, and no stray `.md` files in source directories.
- **No Second Content Store**: Never duplicate Markdown or document trees outside Outline's database.

## Development & Verification Workflow

- Feature specifications, plans, and task breakdowns MUST follow the Spec Kit workflow (`speckit-specify` → `speckit-plan` → `speckit-tasks` → `speckit-implement`) stored under `.specify/` and feature directories.
- Changes affecting TypeScript types or logic SHOULD be verified with `yarn tsc`, `yarn lint`, and targeted Vitest suites before finalizing.

## Governance

This constitution governs all custom development on the `custom` branch and supersedes ad-hoc styling or structural changes. Amendments require updating this file with a semantic version bump (MAJOR for incompatible principle removals/redefinitions, MINOR for new principles or material expansions, PATCH for clarifications) and updating `Last Amended`.

**Version**: 1.1.1 | **Ratified**: 2026-11-24 | **Last Amended**: 2026-11-25
