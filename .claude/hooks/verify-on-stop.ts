#!/usr/bin/env bun
// Claude Code "Stop" hook: Claude can't finish while `bun run verify` fails.
// Exit 0 = allowed to stop. Exit 2 = blocked; stderr is sent back to Claude.
import { $ } from "bun";

const MAX_ATTEMPTS = 3;

const input = await Bun.stdin.json().catch(() => ({}));
const sessionId: string = input.session_id ?? "unknown";
const counterFile = `/tmp/claude-verify-${sessionId}`;

// Nothing changed (e.g. only a question)? Don't run checks.
const changed = (await $`git status --porcelain`.nothrow().quiet().text()).trim();
if (!changed) process.exit(0);

const result = await $`bun run verify`.nothrow().quiet();

if (result.exitCode === 0) {
  await $`rm -f ${counterFile}`.nothrow().quiet();
  process.exit(0);
}

// Count failed attempts so an unfixable failure doesn't loop forever.
const counter = Bun.file(counterFile);
const previous = (await counter.exists()) ? Number(await counter.text()) || 0 : 0;
const attempt = previous + 1;

if (attempt > MAX_ATTEMPTS) {
  await $`rm -f ${counterFile}`.nothrow().quiet();
  process.exit(0);
}
await Bun.write(counterFile, String(attempt));

const output = (result.stdout.toString() + "\n" + result.stderr.toString())
  .trim()
  .slice(-4000);

const lastTry =
  attempt === MAX_ATTEMPTS
    ? "\n\nThis is the LAST attempt. If you cannot fix it, stop and tell the user " +
      "clearly that the work is UNVERIFIED, and paste the failing output."
    : "";

console.error(
  `\`bun run verify\` failed (attempt ${attempt}/${MAX_ATTEMPTS}). You are not done.\n` +
    `Fix the failures below, then finish again. ` +
    `Do not edit, skip or delete tests to make them pass.${lastTry}\n\n${output}`,
);
process.exit(2);
