#!/bin/sh
# PRIORITY ZERO deployment guard (Leo, 2026-12-11)
# All websites remain on Cloudflare. ChatGPT Sites / OpenAI-hosted
# infrastructure is forbidden for production, staging, demos, prototypes.
# If Cloudflare deployment fails: STOP and report. Never substitute platforms.
set -eu
fail() { echo "DEPLOY GUARD: REJECTED - $1" >&2; echo "Priority Zero: Cloudflare only. Stop and report; do not substitute another hosting platform." >&2; exit 1; }
# 1) Explicit target argument, if given, must be a Cloudflare target.
if [ $# -gt 0 ]; then
  case "$*" in
    *chatgpt.site*|*openai*|*OpenAI*) fail "unauthorized hosting target: $*" ;;
    *cloudflare*|*pages.dev*|*workers.dev*|*wrangler*) : ;;
    *) fail "deployment target is not recognizably Cloudflare: $*" ;;
  esac
fi
# 2) Scan deployment config in the repo for forbidden hosting references.
#    (Docs are excluded: they legitimately quote this directive.)
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
for f in "$ROOT"/wrangler*.toml "$ROOT"/wrangler*.json "$ROOT"/wrangler*.jsonc "$ROOT"/package.json "$ROOT"/.openai/hosting.json; do
  [ -e "$f" ] || continue
  case "$f" in */.openai/hosting.json) fail "ChatGPT Sites hosting config present: $f" ;; esac
  if grep -Eiq 'chatgpt\.site|custom-domains\.chatgpt|sites\.openai|openai.*hosting' "$f"; then
    fail "forbidden hosting reference in $f"
  fi
done
echo "DEPLOY GUARD: OK - Cloudflare target, no forbidden hosting references."
