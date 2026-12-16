# Deploy on Vercel

Static site only (`index.html`, `style.css`, `script.js`). No install step and no build command.

[`vercel.json`](./vercel.json) sets `buildCommand` to null and `outputDirectory` to `.` (repo root).

## Dashboard import (recommended)

1. Open **[vercel.com/new](https://vercel.com/new)** (sign in with GitHub if needed).
2. **Import** `samiriggui-code/starship-cockpit-maquette`.
3. Leave framework as **Other** (or Vercel’s static detection). Do **not** add a build command.
4. Click **Deploy**. Production URL appears on the project overview after the first deploy.

Direct clone URL (same flow, repo pre-filled):

<https://vercel.com/new/clone?repository-url=https://github.com/samiriggui-code/starship-cockpit-maquette>

## CLI (optional)

Requires a [Vercel token](https://vercel.com/account/settings/tokens) in `VERCEL_TOKEN`:

```bash
npx vercel@latest deploy --prod --yes
```

Run from the repository root.