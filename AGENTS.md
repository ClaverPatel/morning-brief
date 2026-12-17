<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Morning Brief project context

Before changing the project, read [docs/PROJECT_BRAIN.md](docs/PROJECT_BRAIN.md) for product goals, invariants, and links to the development guide and roadmap. Preserve the generated Next.js sections above.

- Keep the default build, public tests, documentation, and public API examples on synthetic demo data. Do not include the local input file, exact private results, private screenshots, or local-only tests in public artifacts.
- Keep metrics, period comparisons, and data-quality decisions consistent with the project brain. Never fill missing observations with zero or silently resolve conflicting rows.
- Use the API for dashboard data. Do not import the local data file into client components or allow private data in production.
- Check relevant tests and build after meaningful code changes; document what was actually checked. Update project docs when behavior or project priorities change.
- Publishing, deploying, and submitting require explicit user authorization.
