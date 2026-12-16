# Timbank

Tracks prepaid customer hours ("timbank"). See [PLAN.md](./PLAN.md) for the full plan and the PR breakdown.

## Commands

| Command       | What it does                                 |
| ------------- | -------------------------------------------- |
| `vp install`  | Install dependencies                         |
| `vp dev`      | Start the dev server (`bun run dev`, :3000)  |
| `vp check`    | Format (Oxfmt), lint (Oxlint) and type-check |
| `vp test run` | Run the tests once (Vitest)                  |
| `vp build`    | Production build                             |

Stack: TanStack Start, shadcn/ui on Base UI, Tailwind 4, Vite+.
