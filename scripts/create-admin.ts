/**
 * Creates an admin in an org. Use it for the first one, because there is no public sign-up; after
 * that, an org's owner invites the others.
 *
 *   bun run auth:create-admin -- --org capace
 *   bun run auth:create-admin -- --org capace --owner --email anna@capace.se --name "Anna Svensson"
 *   bun run auth:create-admin -- --platform-owner [--org capace --owner]
 *
 * --org <slug>       the org the admin works in (it must exist). Asked for when left out, except
 *                    for a platform owner, who may work in no org.
 * --owner            the admin is the org's owner (invites and removes admins); else an admin.
 *                    Asked for when --org is asked for.
 * --platform-owner   the admin may also create orgs. Give this to one person: you.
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
  options: {
    email: { type: "string" },
    name: { type: "string" },
    org: { type: "string" },
    owner: { type: "boolean", default: false },
    "platform-owner": { type: "boolean", default: false },
  },
});

const platformOwner = args["platform-owner"] === true;
if (args.owner && !args.org) fail("--owner needs --org: the owner of which org?");

// Asked for when left out, like the email and name, so `bun run prod:create-admin` works as it is.
let orgSlug = args.org;
let owner = args.owner === true;
if (!orgSlug && !platformOwner) {
  orgSlug = (await ask("Org (its slug, e.g. capace): ")).trim();
  if (!orgSlug) fail("An admin works in an org. Give its slug.");
  owner = /^(y|yes|j|ja)$/i.test((await ask("The org's owner? (y/N): ")).trim());
}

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
const { addMember, findOrgBySlug } = await import("#/server/orgs.ts");

// Checked before the account is made, so a typo can't leave an admin without an org.
const org = orgSlug ? await findOrgBySlug(orgSlug) : null;
if (orgSlug && !org) fail(`There is no org with the slug "${orgSlug}".`);

try {
  const { user } = await createAccount({
    email: email.data,
    name: name.data,
    password,
    role: "admin",
    platformOwner,
  });
  if (org) {
    await addMember({
      userId: user.id,
      organizationId: org.id,
      role: owner ? "owner" : "admin",
    });
  }
  const where = org ? ` in ${org.name} (${owner ? "owner" : "admin"})` : "";
  const platform = platformOwner ? ", platform owner" : "";
  console.log(`\nCreated admin ${user.email}${where}${platform}. They can sign in at /login.`);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  fail(
    /exist|already|unique/i.test(message)
      ? `An account for ${email.data} already exists.`
      : message,
  );
}
process.exit(0);
