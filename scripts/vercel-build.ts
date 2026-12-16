/**
 * Vercel's build command (see vercel.json). Run with `bun --no-env-file`, so a local `.env.local`
 * never counts as production.
 *
 * - Not production (a preview, a development build, your own machine): builds, nothing else.
 * - Production on Vercel: checks the environment first and stops on any problem, then builds,
 *   then applies the database migrations. A failing build never touches the database, and if a
 *   migration fails the build fails, so Vercel keeps the deploy that is live.
 *
 * Migrations run before the new code is live, while the old code still serves visitors. So a
 * migration must work with the code before it, too: add things, don't rename or remove them in
 * the same deploy. See docs/deploy.md.
 */
import { spawnSync } from "node:child_process";

import { deployPlan } from "./deploy-plan.ts";

function run(command: string, args: string[]): void {
  console.log(`\n> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, { stdio: "inherit", env: process.env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const plan = deployPlan(process.env);

if (plan.kind === "production" && plan.problems.length > 0) {
  console.error(
    "\nProduction deploy stopped. Fix these in Vercel (Settings, Environment Variables):",
  );
  for (const problem of plan.problems) console.error(`  - ${problem}`);
  console.error("Nothing was built or migrated.");
  process.exit(1);
}

console.log(
  plan.kind === "production"
    ? "Production build: build, then migrate the production database."
    : plan.reason,
);

run("bun", ["run", "build"]);
if (plan.kind === "production") run("bun", ["run", "db:migrate"]);
