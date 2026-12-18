# Deploying Timbank

Production is the Vercel project connected to `main` on GitHub. Merging a PR into `main`
deploys it. The database is Neon: the `main` branch is production, a separate branch is dev.

## What happens on a deploy

Vercel runs `bun --no-env-file scripts/vercel-build.ts` (set in `vercel.json`):

| Build                            | What it does                                                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production (`main`)              | 1. Checks the environment variables and stops on any problem. Nothing is built or migrated then. 2. Builds. 3. Applies the database migrations to production. |
| Preview (a PR or another branch) | Builds only. Never migrates.                                                                                                                                  |
| Your own machine                 | Builds only. Never migrates. Local `.env` files are ignored.                                                                                                  |

If the build fails, the database is not touched. If a migration fails, the deploy fails and
the version that is live stays live. The build log says what went wrong.

## Environment variables (Vercel, Settings, Environment Variables)

Production needs all of these. The build checks them by name and never prints a value.

| Name                            | What                                                                         | Where from                    |
| ------------------------------- | ---------------------------------------------------------------------------- | ----------------------------- |
| `DATABASE_URL`                  | Neon, pooled address                                                         | The Neon integration sets it  |
| `DATABASE_URL_UNPOOLED`         | Neon, direct address, for migrations (`POSTGRES_URL_NON_POOLING` also works) | The Neon integration sets it  |
| `BETTER_AUTH_URL`               | The site's address, `https://…`                                              | Your domain                   |
| `BETTER_AUTH_SECRET`            | At least 32 characters                                                       | `openssl rand -base64 32`     |
| `SENDGRID_API_KEY`              | Sends login links and alerts                                                 | SendGrid, API Keys            |
| `EMAIL_FROM`, `EMAIL_FROM_NAME` | The sender. Optional: defaults to `timbank@capace.se` and "Timbank"          | A sender verified in SendGrid |
| `INVOICE_EMAIL`                 | Where invoice bases are sent. Optional: defaults to `faktura@capace.se`      | Your invoicing inbox          |

Never set these on Vercel: `ALLOW_TEST_SEED`, `TEST_ADMIN_EMAIL`, `TEST_ADMIN_PASSWORD`,
`TEST_CUSTOMER_EMAIL`. They are for the browser tests on the dev database, and a production
build with any of them set is stopped.

## Checklist

### Once

- [ ] In Vercel, Settings, Environment Variables: Production has everything in the table.
- [ ] Preview does **not** use the production database. Its `DATABASE_URL` must point at a Neon
      branch that is not `main`. A preview never migrates, so on the production database it
      would run new code against the old tables, with real customer data.
- [ ] There is an admin in production. If not: `bun run prod:create-admin` in your own terminal. It
      asks for the org the admin works in (its slug, e.g. `capace`) and whether they own it.

### Each deploy

- [ ] The PR is reviewed and `bun run ready` passed.
- [ ] Merge into `main`.
- [ ] In Vercel, Deployments, open the build log. Look for
      `Production build: build, then migrate the production database.` and
      `migrations applied successfully!`. If it says `building only` instead, the database was
      **not** migrated: run `bun run prod:migrate` yourself, and tell Claude, since then Vercel
      did not pass `VERCEL_ENV` to the build.
- [ ] Open the site, sign in, and open a customer.

## Writing migrations that are safe to deploy

The migration runs at the end of the build, while the old version still serves visitors for a
moment. So every migration must also work with the code that is live before it:

- Adding a table, or a column with a default or that may be empty: fine in one deploy.
- Renaming or removing a column or table: two deploys. First stop using it in the code, deploy;
  then remove it in a migration, deploy.
- Making an existing column required: first fill every row, then add the rule.

## Going back

Vercel, Deployments, a previous deploy, "Instant Rollback" puts the old code back, but **not**
the database: migrations are never undone. With migrations written as above, the old code still
works with the newer database.

## Doing it by hand

`bun run prod:migrate` still works, in your own terminal (it asks for the direct production
connection string with hidden input, and refuses the dev database). Use it if a deploy's
migration failed and you have fixed the cause, or to migrate before merging.
