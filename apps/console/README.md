# Console

The web console of Smart Lighting System: the lights with their live state, a page per light for color, white, segments, effects, scenes, music and settings, and pages for looks, screen sync, schedules, automations and settings. Screen sync takes its picture from the screen agent in apps/screen-agent or from a screen shared in the browser; browsers share a screen only on a secure page, so sharing from the console works over HTTPS or on localhost. It is a Next.js 16 static export with React 19, Tailwind v4 and shadcn/ui, installs on a phone as a standalone app and follows the system light or dark theme. The service image builds it and serves it beside the API on one port. See the root README for the product.

## Run

The service in deploy/server builds the console into its image. For development, start the service and run the dev server, which rewrites /api, including the /api/live websocket, to SLS_DEV_ORIGIN:

```
pnpm install --frozen-lockfile && pnpm dev
```

## Test

The console has no unit tests; lint, type check and build are its checks. Run them from the repository root:

```
docker run --rm -u $(id -u):$(id -g) -e HOME=/tmp -e COREPACK_HOME=/tmp/corepack -e PATH=/tmp/bin:/usr/local/bin:/usr/bin:/bin -v $PWD/apps/console:/app -w /app node:24 sh -c "mkdir -p /tmp/bin && corepack enable --install-directory /tmp/bin && pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm build"
```

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| SLS_DEV_ORIGIN | http://127.0.0.1:8760 | Origin the dev server proxies /api to |

## Layout

| Folder | Holds |
|---|---|
| app | Routes, the root layout and the theme in globals.css; a light page is /light/?id=<id> |
| components/ui | The shadcn/ui primitives |
| components/shell | The app shell: sidebar and tab bar, page header, sign-in gate, live banner and shared primitives; a new page adds its entry to navigation.ts |
| components/controls | Color wheel, sliders, color fields and the animated effect preview |
| components/actions | The action builder and target picker shared by looks, schedules and automations |
| components/lights, home, light, looks, sync, schedules, automations, settings | Components per screen |
| lib | API client and types, stores with optimistic updates and the live websocket, color math, effect renderers and formatting |
| lib/sync.ts, lib/sync-settings.ts | The screen sync store with its live previews, and the per-light layout rules and checks |
| lib/share.ts, lib/share-link.ts, lib/share-capture.ts, lib/share-worker.ts | Browser screen sharing: the share session, the source socket, the downscale and frame packing, and the worker that reads frames in the background |
| public | Manifest and icons |
