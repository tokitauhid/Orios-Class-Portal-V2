---
name: orios-deploy-verify
description: Deploy and live-verification workflow for Orios Class Portal V2 (Cloudflare auto-deploy on push to master, Supabase CLI remote migrations for orios-class-v2, and Playwright MCP verification on https://notes.tokitauhid.com). Use whenever deploying changes, running DB migrations, or verifying the live production site.
---

# Orios Class Portal V2 — Deploy & Verify Workflow

## 1. Deployment (Cloudflare Workers Auto-Deploy)
- Production URL: `https://notes.tokitauhid.com`
- Pushing directly to `master` (`git push origin master`) automatically triggers Cloudflare Workers build & deployment via `@opennextjs/cloudflare`.
- Do **not** manually modify Cloudflare tunnels, Docker containers, or Tailscale settings; git push to `master` is the deployment trigger.
- Before pushing, run `npm run build:next` (and check `npx eslint` on modified files) to ensure clean Next.js compilation.

## 2. Remote Database Migrations (Supabase CLI)
- Supabase project: `orios-class-v2`
- Project ref: `urzdhkkpfaibpddnaygl`
- Run write migrations against the remote database:
  ```bash
  npx -y supabase db query --remote=urzdhkkpfaibpddnaygl --yes "<SQL_STATEMENTS>"
  ```
- Inspect/verify schema or rows safely with `--read-only`:
  ```bash
  npx -y supabase db query --remote=urzdhkkpfaibpddnaygl --read-only "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'exams' ORDER BY ordinal_position;"
  ```
- Always keep `supabase_schema.sql` and `db_migration.sql` in sync with any schema changes applied remotely.

## 3. Live Verification with Playwright MCP
After pushing to `master`:
1. Wait ~45–60 seconds (using the `schedule` tool, never shell `sleep`) or check `gh api repos/tokitauhid/Orios-Class-Portal-V2/deployments` for Cloudflare Workers to finish deploying.
2. Use the `playwright` MCP server tools (`browser_navigate`, `browser_snapshot`, `browser_console_messages`, `browser_network_requests`, `browser_click`, `browser_close`):
   - Check public routes:
     - `https://notes.tokitauhid.com/` (Verify upcoming countdowns, Today's Schedule, and clicking an item opens `ResourceDetailModal` with attachments).
     - `https://notes.tokitauhid.com/schedule`
     - `https://notes.tokitauhid.com/notes`
     - `https://notes.tokitauhid.com/assignments`
     - `https://notes.tokitauhid.com/lab-reports`
     - `https://notes.tokitauhid.com/files`
   - Check admin routes (note: `/admin/*` gates behind `/admin/login` when unauthenticated — verify redirect/render without bypassing auth):
     - `https://notes.tokitauhid.com/admin/exams`
   - Check `browser_console_messages` (filter errors) and `browser_network_requests` for failed API/Supabase calls.
3. Always call `browser_close` when verification is complete.
