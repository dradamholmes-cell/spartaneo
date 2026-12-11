# AGENTS

## PRIORITY ZERO — Permanent Owner Directive (Leo, 2026-12-11)

All websites remain on Cloudflare. Under no circumstances may any Round Table agent migrate, recreate, publish or substitute our websites using ChatGPT Sites or OpenAI-hosted website infrastructure. This applies to production, staging, demonstrations and prototypes without exception.

- Audit existing websites/deployment configurations for violations; report discrepancies before modifying production.
- Before any deployment, run `scripts/deploy-guard.sh` (pass the target, e.g. `scripts/deploy-guard.sh cloudflare-pages`). It rejects unauthorized hosting targets. If Cloudflare deployment fails, stop and report the problem. Never substitute another hosting platform.
- All core websites must remain operational if Leo cancels his ChatGPT subscription or OpenAI ceases operations.
- GitHub retains the source. Cloudflare runs the websites. Leo retains control. AI agents are replaceable.
- This is a permanent, non-negotiable architectural requirement, not a suggestion.
