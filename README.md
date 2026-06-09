# Collatz Forest Explorer

An interactive high-performance visualization of the Collatz Conjecture trajectories, rendered as a procedural branching forest.

## Features

- **Procedural Geometry**: Custom branching angles for even and odd transformations.
- **Multi-Seed Distribution**: Generate paths using Primes, Fibonacci, Mersenne numbers, and more.
- **OEIS Lookup**: Search ~100 classic integer sequences by A-number or name; 59 are formula-backed and generate as many starting paths as the slider allows.
- **Deep Precision**: Supports values up to $2^{64}$ and beyond using `BigInt` compute pipelines.
- **Color Engines**: Map trajectory data to color using value hashes, traffic density, parity, or iteration depth.
- **Export Capabilities**: High-resolution PNG and SVG export for artistic use.
- **Performance Optimized**: Heavy computations offloaded to Web Workers using a vectorized path grouping strategy.

## The Mathematics

The visualization is based on the **Collatz Conjecture** (also known as the $3n+1$ problem). For any positive integer $n$:
1. If $n$ is even, $n = n / 2$
2. If $n$ is odd, $n = 3n + 1$

The conjecture states that no matter what value of $n$ you start with, it will always eventually reach 1.

### Visual Logic
- Each trajectory is treated as a branch starting from 1 (the root).
- **Even branches** rotate the segment by a specific angle $\theta_e$.
- **Odd branches** rotate the segment by $\theta_o$.
- Segment lengths are attenuated based on the magnitude of the number, creating a natural fractal structure.

## Technical Stack

- **React + Vite**
- **TypeScript**
- **Tailwind CSS**
- **Motion** (Animations)
- **Lucide React** (Icons)
- **Web Workers** (Compute engine)

## Performance Considerations

Rendering tens of thousands of SVG paths is computationally intensive for the browser's layout engine. 

### Why do thick lines cause slowdowns?
When `Thickness` is increased at high `Path Counts`:
- **Fill Rate**: Thick lines cover more pixels, increasing the GPU fill rate requirements.
- **Alpha Blending**: When lines are semi-transparent (`Opacity < 100%`), every overlapping pixel requires complex color blending calculations.
- **Stroke Complexity**: The browser must calculate the "outline" of thick strokes (especially with `round` linecap), which is more complex than thin line approximations.

To maintain 60FPS interactivity, consider reducing `Opacity` or `Thickness` when visualizing more than 20,000 paths simultaneously.

## Deployment

This is a fully static SPA deployed to **Cloudflare Workers Static Assets**.

```bash
npm install
npm run build      # outputs to ./dist
npx wrangler login # one-time auth
npm run deploy     # builds + wrangler deploy
```

Configuration lives in [`wrangler.jsonc`](./wrangler.jsonc). SPA routing is
handled via `not_found_handling: "single-page-application"`.

### Deploying with multiple Cloudflare accounts

Interactive `wrangler login` stores a single active account, which is awkward
when you have more than one (and can hang under WSL). The reliable approach is a
scoped **API token**, which selects the account directly and skips the browser
flow:

1. Create a token: Dashboard → My Profile → API Tokens → **Edit Cloudflare
   Workers** template → pick the target account.
2. Copy [`.env.example`](./.env.example) to `.env` (gitignored) and fill in
   `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
3. Deploy with the token loaded from `.env`:

   ```bash
   npm run deploy:env
   ```

`CLOUDFLARE_API_TOKEN` overrides any stored login, so the token — not the
"active" account — decides where the deploy goes. Swap `.env` to target a
different account.

## License

Released under the [MIT License](./LICENSE).
