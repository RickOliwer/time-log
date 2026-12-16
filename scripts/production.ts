/**
 * Runs a one-off job against the PRODUCTION database. Run it yourself in a terminal:
 *
 *   bun run prod:migrate         applies the migrations
 *   bun run prod:create-admin    creates an admin (asks for email, name and password)
 *
 * It asks for the connection string with hidden input, so nothing ends up in your shell history
 * or on screen. Copy it from Neon (branch main, Connect). It refuses the dev database, shows the
 * host, and wants you to type "production" before it does anything. It needs a real terminal.
 * Nothing is written to a file.
 */
import { config } from "dotenv";
import { spawnSync } from "node:child_process";

import { ask, askHidden, fail } from "./prompt.ts";
import { baseHost, checkProductionTarget } from "./production-target.ts";

config({ path: ".env.local", quiet: true });

const JOBS = {
  migrate: {
    // Migrations need the direct address, which Neon shows with Connection pooling off.
    needs: "direct",
    variable: "DATABASE_URL_UNPOOLED",
    command: ["bun", "run", "db:migrate"],
    prompt: "Production DIRECT connection string (pooling off, hidden): ",
  },
  "create-admin": {
    needs: "any",
    variable: "DATABASE_URL",
    command: ["bun", "run", "auth:create-admin"],
    prompt: "Production connection string (hidden): ",
  },
} as const;

const jobName = process.argv[2];
const job = jobName && jobName in JOBS ? JOBS[jobName as keyof typeof JOBS] : undefined;
if (!job) fail(`Usage: bun scripts/production.ts <${Object.keys(JOBS).join("|")}>`);

// The dev database, so it can be refused even if it is pasted by mistake.
const devHosts = [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED]
  .filter((value): value is string => Boolean(value))
  .map((value) => new URL(value).hostname);

const raw = await askHidden(
  job.prompt,
  "This needs a real terminal: run it yourself, not through a tool.",
);
const target = checkProductionTarget(raw, devHosts, job.needs);
if (!target.ok) fail(target.message);

console.log(
  `\nDatabase host: ${baseHost(target.host)}   (the dev database is ${devHosts[0] ? baseHost(devHosts[0]) : "unknown"})`,
);
console.log(`About to run "${job.command.join(" ")}" against PRODUCTION.`);
if ((await ask('Type "production" to continue: ')) !== "production")
  fail("Cancelled. Nothing was changed.");

const [program, ...args] = job.command;
const result = spawnSync(program!, args, {
  stdio: "inherit",
  env: { ...process.env, [job.variable]: raw.trim() },
});
process.exit(result.status ?? 1);
