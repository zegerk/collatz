# AGENTS.md

Guidance for AI coding agents working in this repository.

## Project

**Collatz Forest Explorer** — a fully client-side React + Vite + TypeScript SPA
that visualizes Collatz Conjecture trajectories as a procedural branching forest.
All heavy computation runs in a Web Worker. There is **no backend**; deployment is
static (Cloudflare Workers Static Assets).

## Commands

```bash
npm install
npm run dev        # vite dev server on :3000
npm run lint       # tsc --noEmit (this is the ONLY lint; there is no ESLint)
npm run build      # vite build -> ./dist
npm run preview    # serve the production build
npm run deploy     # build + wrangler deploy
npm run deploy:env # build + deploy using CLOUDFLARE_API_TOKEN from .env
```

Always run `npm run lint` (typecheck) before considering a change done. Run
`npm run build` to validate the worker bundle compiles.

## Architecture

- `src/App.tsx` — UI, controls, changelog, version label.
- `src/components/CollatzGraph.tsx` — orchestrates the worker, holds the shape
  cache, renders SVG path groups. Treats worker `generatedShapeData` as opaque.
- `src/lib/collatzWorker.ts` — the compute engine (all the performance-critical
  code). Pipeline: seed generation → trajectory trace → subtree-sum frequency
  pass → layout DFS → render DFS (builds `pathGroups`) → `postMessage`.
- `src/lib/collatzCache.ts` — in-memory caches (`collatzShapeCache`,
  `collatzCache`). No persistence; a page reload clears them.

## Critical invariant: byte-identical visual output

The worker has been heavily optimized. **Any change to `collatzWorker.ts` must
produce byte-for-byte identical output** (same `pathGroups` strings, bounds,
`maxFrequency`, counts) unless a visual change is explicitly requested. Before
shipping a worker change, verify parity empirically with a temporary Node harness
that runs the old vs new formulation over many seed methods and color/width modes
and compares output — do not eyeball it.

Specific parity landmines (learned the hard way):
- **Integer parity:** use `% 2` for `number` values, NOT `& 1` (bitwise `&`
  coerces to 32-bit and breaks for values > 2^31). Use `& 1n` only for `bigint`.
- **Node identity / dedup is by VALUE, not representation.** Values ≤ 2^53 are
  interned via a `number`-keyed map; values > 2^53 via a decimal-string-keyed map.
  A trajectory can rise above 2^53 and fall back below, so the same value must map
  to one index regardless of the current number/bigint flag.
- **`magnitude`** depends on the decimal-string LENGTH for large values
  (`s.length < 15` branch). Preserve exactly.
- **`colorMethod === 'value'`** hashes the DECIMAL STRING of the node value
  (`idHash(String(nodeValue[idx]))`), not the internal index.
- **DFS push order** determines `pathGroups` concatenation order. Any reordering
  of stack pushes changes output bytes.
- **Do NOT** replace `.toFixed(1)` with `Math.round(x*10)/10` (different
  half-rounding, `-0`, and `.0` suffix) or swap divisions for reciprocal-multiply
  (`a/b !== a*(1/b)` in floating point). These break byte parity.

## BigInt correctness

Values above `Number.MAX_SAFE_INTEGER` (2^53) must stay correct via `BigInt`.
`wasBigIntUsed` (surfaced as `isHighPrecision`) must still flip true for seed
methods that exceed 2^53 (factorials, powers_of_three, large_odds, random at 1e15).
Stay in TypeScript — Rust/WASM was evaluated and rejected (the bottleneck was
string/Map/BigInt overhead, not raw arithmetic).

## Versioning

The user-facing version lives in `src/App.tsx`: the `CHANGELOG` array plus two
literal labels ("Theoretical Math Lab vX.Y.Z" and the version badge button). Keep
`package.json` `version` in sync. When bumping, add a `CHANGELOG` entry in
user-facing language (no internal "phase" jargon).

## Environment notes

- If you develop under **WSL on Windows** with the workspace on the Windows
  filesystem (`/mnt/c/...`), `vite build` is noticeably slower (~1–1.5 min).
  Working from the native Linux filesystem avoids this.
- Secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) belong only in `.env`
  (gitignored), never in committed files. See README "Deploying with multiple
  Cloudflare accounts".
- Clean up any temporary harness/log files you create before finishing.
