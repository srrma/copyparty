# copyparty webapp

Modern frontend shell (Vite + React + TypeScript + Tailwind + shadcn/ui).

## Develop

```sh
pnpm install
pnpm dev      # http://localhost:5173
pnpm build    # tsc + vite build -> dist/
pnpm lint     # oxlint
```

## Layout notes

- Design skeleton follows Google Drive (top search bar,
  left sidebar, toolbar above file list, list/grid toggle)
  with Dropbox blue accent (`--primary`).
- Data is mocked in `src/App.tsx` for now. Wiring to the
  copyparty `?ls` JSON API is the next phase; the server
  itself is untouched.
