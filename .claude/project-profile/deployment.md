# Deployment

## CI/CD
- Platform: **GitHub Actions** (`.github/workflows/main.yml`, name "Astro Blog")
- Trigger: `push` to `prd/blog` (or `workflow_dispatch`; `deploy` job gated to `refs/heads/prd/blog`)
- Two jobs:
  1. **build** (`ubuntu-latest`): checkout → setup mise (`jdx/mise-action`) → cache bun deps (key `gh-bun-${hashFiles('blog/bun.lock')}`) → `bun install --frozen-lockfile` (only on cache miss) → install Playwright Chromium for static Mermaid diagrams → `bun run build` → upload `dist` artifact (1-day retention)
  2. **deploy** (`[self-hosted, raspi4]`, needs build): sparse-checkout `Dockerfile`+`nginx.conf`+`security-headers.conf` → download `dist` → `docker build -t astro-blog blog` (BuildKit) → stop/rm old container → `docker run -d --name astro-blog --restart unless-stopped --memory=256m --cpus=1 --cap-drop=ALL --security-opt=no-new-privileges:true -p 127.0.0.1:4321:8080 -v /home/jun/blog-files:/home/files:ro astro-blog` → delete artifact

## Hosting
- Self-hosted GitHub Actions runner on **Raspberry Pi 4** (performance matters — keep build lean)
- Container: `nginxinc/nginx-unprivileged:1.27-alpine` serving static `dist/` on `127.0.0.1:4321` (host) → `8080` (container)
- Image files bind-mount: host `/home/jun/blog-files` → container `/home/files` (read-only) → nginx `/files/`
- SSH access to RPi: `ssh raspi` (key-based via `~/.ssh/config`)

## Environments
| Env | Branch | URL/Config |
|-----|--------|------------|
| Production | `prd/blog` | https://www.jun-devlog.win |
| Local dev | any | `bun dev` → http://localhost:4321 (`--mode dev`) |

## Environment Variables
- Build modes via Astro `--mode`: `dev` (`bun dev`, `bun run build-dev`) / `prd` (`bun run build`)
- Access pattern: `import.meta.env.*` (Astro/Vite); bare `process.env` allowed (eslint `node/prefer-global/process` off)
- Site metadata/config: `src/config.yml` (+ `src/utils/config.ts` loader)

## Build Output
- Command: `bun run build` (`astro build --mode prd`)
- Output dir: `dist/`
- Type: **SSG** (static site; `passthroughImageService()` — no build-time image optimization)

## Image Asset Publishing (separate from CI)
- `blog/image-assets/<collection>/` → `convertToWebp` → `generateVariants --match <slug>` →
  rsync scoped to the new files. Commit `src/data/imageManifest.json`; the images are gitignored.
- `/publish-images --full` needs `--exclude=media/` so it does not delete historical `/files/media/` images.
