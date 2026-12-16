# TypeScript Conventions

- Keep TypeScript strict. Fix type errors; never weaken compiler options.
- No `any`. Data from requests, forms, the database driver, email providers
  and other external boundaries is `unknown` until validated or narrowed.
- Validate all input with Zod: server function input, route params and
  search params. Derive the types from the schema (`z.infer`) instead of
  writing them twice.
- Database types come from the Drizzle schema (`$inferSelect` /
  `$inferInsert`). Don't hand-write types that mirror a table.
- Every server function that touches customer data starts with
  `requireAdmin()` or `requireCustomer()`. A customer's `customerId` always
  comes from the session, never from input.
- Money and time are integers: minutes, whole hours and SEK. Never use
  floating point for money. If a value seems to need decimals, ask first.
- Work dates and purchase dates are calendar dates (`YYYY-MM-DD`). Compare
  them as dates, never through `Date` objects with time zones.
- Use the `#/*` import alias for imports from `src`.
- Use `import type` for type-only imports.
- Mark values `readonly` when callers shouldn't change them. Never mutate
  objects received from another layer.
- Use descriptive domain names (`timebank`, `timeEntry`, `overtimeInvoice`),
  not `data`, `item` or `result`.
- File names are kebab-case, except route files, which follow TanStack
  Router's naming.
- Declare components and top-level functions with `function`, not `const` +
  arrow. Arrows are fine for inline callbacks and small local helpers.
- Never silence a check: no `@ts-ignore`, `@ts-expect-error`, lint-disable
  comments or `as unknown as` without asking me first.
- Ask me before changing tsconfig or lint rules.
