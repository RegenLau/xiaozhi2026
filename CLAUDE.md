# Project Guidelines

## Purpose

This repository preserves the SaiAdmin 6.x official frontend and replaces every backend dependency with a local in-memory Mock API. It is for product prototypes and frontend work; it must not add PHP, Webman, a database, an ORM, or production backend behavior.

## Source of Truth

- Frontend baseline: `saithink/saiadmin6.x` commit `25f2736d38de21910f135da2be0e3fc2e182b5ad`, directory `saiadmin-artd`.
- Preserve official pages, menus, components, interactions, and `backend` access mode unless a product requirement explicitly changes them.
- The former `RegenLau/saiadmin-base` repository is not an implementation source.
- Follow `SAIADMIN.md`, `docs/architecture.md`, and `docs/feature-workflow.md`.

## Architecture Boundary

- Vue pages call typed API modules and never import Mock fixtures.
- API modules use `src/utils/http`; local `/api` traffic is proxied to `mock-api`.
- Mock responses follow the existing official contract, normally `{ code, message, data }`.
- Dynamic menus remain sourced from `/core/system/menu`.
- Replacing Mock with a real backend must not require page rewrites.
- Mock state may be mutable in memory and resets on restart; do not add persistence.

## UI Rules

- Reuse official SaiAdmin `Art*` / `Sa*` components first, then Element Plus.
- Do not add another UI library or restyle inherited pages without an explicit requirement.
- A visible control must have a working API-backed behavior; page-local fake data is not acceptable.
- Preserve loading, validation, empty, error, permission, and responsive behavior already provided by the official frontend.

## Change Rules

- Make surgical changes and preserve upstream framework code unless a verified defect blocks official functionality.
- New Mock routes must match the frontend method, path, request shape, response shape, and response content type.
- New dynamic routes must point to an existing component and use unique route names.
- Only edit `CLAUDE.md`; `AGENTS.md` must remain a symlink to it.

## Verification

- Run `pnpm mock:check` after Mock changes.
- Run `pnpm lint` and `pnpm build` after frontend changes.
- For end-to-end work, verify health, proxied login, dynamic menu registration, every changed page, action requests, and browser console output.
