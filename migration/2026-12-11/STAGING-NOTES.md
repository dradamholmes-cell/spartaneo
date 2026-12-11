# Mac staging preparation — December 11, 2026

Production DNS, existing hosting deployments, custom domains and production resources have not been changed.

The owner approved saving a rollback copy and removing `.openai/hosting.json` from this migration branch. The rollback copy is retained on the Mac outside the repository. The guard now passes for Cloudflare Pages.

Recovered all original 630 files. All original manifest hashes matched except the intentionally corrected Worker. The mannequin binary matches the live image (SHA-256 `3a41a675e1903a67e50488654ea7af0e6dafba5780a1b79a522703f71c6ddd0e`) and is added to `public/environment/`.

Corrected migration routing: mannequin was accidentally in the HTML page set; `/lab/l.origin` was shadowed by the generic project shell; `/trippy/` and `/rap-room/` were missing their live 308 redirects. Original content and shirt destinations remain preserved.

The prepared `/hatchet` page contained a previously undocumented ChatGPT Sites iframe. Recovered the owned game source at `94baa7a1e9f40d242a204f50351725019fc55242`, co-op source at `646947e7fab9cafe836e110dbd5b5e2775c5355f`, and configuration service source at `cf710d2c72443ba9461ed35e081ba9cf527583db`. The game script equals the publicly served script. The game assets now live under `/_hatchet/`, its room service under `/_hatchet-coop/`, and captured configuration under `/_hatchet-kp/config`. The `/hatchet` URL remains the same. Configuration editing stays unsupported in this preview, consistent with the other snapshot APIs. No Sites hosting or publication calls were made.

Preview room storage uses the separate R2 bucket `spartaneo-migration-staging`. `wrangler.toml` binds it only in `env.preview`; production is not configured for this release.

Local validation: 804 original-route/content checks passed, plus game asset/config and room create/join/presence/update/read/access-denial checks. The co-op source's VS test passed. The unmodified game's `versus-game.test.mjs` fails at line 81: campaign cash is 80 while the test expects 5. This baseline game-balance failure was not changed during migration.

The live shirt catalog API exactly matches the captured 87 shirts at $14.68. The current live browser rendered 82 shirts; the local preview rendered 87, including the five Christmas designs. Search returned one Krampus shirt and New drops returned six. All 87 product redirects retain live behavior, including five Christmas links to the generic storefront.

Outstanding validation limits: the handoff's full 961-line URL inventory, redirect-probes JSON, full DNS rollback snapshot, and authenticated content were not included in the GitHub preparation package or local chunks. Existing API snapshots do not implement checkout/shipping, suggestions, admin, database writes or live catalog freshness. `/tools*`, `/studio*`, `/plato*` remain unavailable on staging as documented in the handoff. Production approval is not requested until these gaps are resolved or explicitly accepted.

The final `_worker.js` and `_hatchet-coop.js` are the deployment sources. `hatchet/`, `hatchet-page.html`, and `hatchet-config.json` preserve the additional migrated assets; copy those to `staging/_hatchet/`, `staging/hatchet/index.html`, and `staging/_hatchet-config.json` when reconstructing the bundle. The original generator predates this integration and must not overwrite the final Worker.
