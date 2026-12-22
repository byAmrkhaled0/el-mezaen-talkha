# Final Release Build Verification

- Base: `ELMEZAEN-CLIENT-RELEASE-R3.zip`, SHA256 `DAF6CCCEB2C2D8C2AF594BB49668EE0903728526D7F08CD990EE95F9D6E20602`.
- The frozen R3 archive remains unchanged. The release candidate changes build tooling only in `scripts/finalize-font-preloads.mjs` and includes `scripts/verify-offline-font-cache.mjs`.
- Root cause: Vite emits Fontsource files under content-hashed names and removes the source HTML `/node_modules/@fontsource/...` preload references. The old finalizer required those literal references and failed even though the exact font files were present in `dist/assets`.
- Fix: resolve a unique Vite asset by filename stem and SHA256 of its bytes, insert its exact hashed URL as the font preload in each built HTML entry, and include that URL in `OFFLINE_CORE`. The cache version is recalculated from the resulting list. No font, weight, typography, UI or application logic changed.

## Verification performed

- `npm ci --no-audit --no-fund`: PASS from the unchanged candidate lockfile.
- `npm run build`: PASS using the standard production build command.
- `npm run verify:build`: PASS, including route assets, stylesheets, PWA, SEO and client-secret checks.
- `node .\scripts\verify-offline-font-cache.mjs`: PASS; all six configured fonts were byte-identical to unique Vite output assets, preloaded from all 19 HTML entries and present in `OFFLINE_CORE`; the Service Worker cache version matched the final cache list.
- Vite emitted its existing non-blocking large-chunk advisory. No dependency or lockfile changes were made.

This is local build evidence only; no production deployment was performed.

- Production frontend config check: PASS (projectId=el-mezaen-talkha, __USE_EMULATORS__=false, existing domain). Emulator QA override files, synthetic fixture runners, preview overrides and Vercel local link data are excluded from the release package and listed in .gitignore.

