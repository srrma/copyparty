# copyparty webapp

Modern frontend shell (Vite + React + TypeScript + Tailwind + shadcn/ui).

## Develop

```sh
# start the backend with a test volume (read/write by default)
python3 -m copyparty -v /tmp/pub::rwmdg -p 3923

# then start the dev server (proxies ?ls + mutations to :3923)
VITE_BACKEND=http://127.0.0.1:3923 pnpm dev
pnpm build    # tsc + vite build -> dist/
pnpm lint     # oxlint
```

## Layout notes

- Familiar file-browser skeleton (top search bar, left sidebar,
  toolbar above file list, list/grid toggle) with Dropbox blue
  accent (`--primary`).
- The file browser reads the live `?ls` JSON API: listing,
  folder navigation, search filter, chunked uploads, mkdir,
  and delete. Without a backend the error state shows.
