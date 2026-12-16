/**
 * Creates an admin. Use it once to make the first one, because there is no public sign-up.
 *
 *   bun run auth:create-admin
 *   bun run auth:create-admin -- --email anna@capace.se --name "Anna Svensson"
 *
 * The password is asked for with hidden input. It is never taken from the command line, which
 * would leave it in your shell history. For automation it can be given as ADMIN_PASSWORD.
 * An existing account is never changed. It uses the database in .env.local.
 */
import { config } from "dotenv";
import { parseArgs } from "node:util";
import { z } from "zod";

import { passwordPolicyError } from "#/lib/auth-policy.ts";

import { ask, askHidden as readHidden, fail } from "./prompt.ts";

config({ path: ".env.local", quiet: true });

const askHidden = (question: string) =>
  readHidden(question, "No terminal for the password prompt. Set ADMIN_PASSWORD instead.");

// `bun run auth:create-admin -- --email ...` passes the `--` on to the script. Drop it.
const argv = process.argv.slice(2);
if (argv[0] === "--") argv.shift();

const { values: args } = parseArgs({
  args: argv,
  options: { email: { type: "string" }, name: { type: "string" } },
});

const email = z.email().safeParse(args.email ?? (await ask("Email: ")));
if (!email.success) fail("That is not a valid email address.");

const name = z
  .string()
  .trim()
  .min(2)
  .safeParse(args.name ?? (await ask("Name: ")));
if (!name.success) fail("Enter a name of at least 2 characters.");

let password = process.env.ADMIN_PASSWORD;
if (!password) {
  password = await askHidden("Password (hidden): ");
  if (password !== (await askHidden("Repeat the password: "))) fail("The passwords do not match.");
}
const problem = passwordPolicyError(password);
if (problem) fail(problem);

// Imported after dotenv has run, because the database module reads DATABASE_URL on import.
const { createAccount } = await import("#/server/accounts.ts");

try {
  const { user } = await createAccount({
    email: email.data,
    name: name.data,
    password,
    role: "admin",
  });
  console.log(`\nCreated admin ${user.email}. They can sign in at /login.`);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  fail(
    /exist|already|unique/i.test(message)
      ? `An account for ${email.data} already exists.`
      : message,
  );
}
process.exit(0);
