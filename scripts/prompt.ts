import { createInterface } from "node:readline/promises";

export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Asks a question in the terminal and returns the trimmed answer. */
export async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

/** Reads a line from the terminal without showing what is typed or pasted. */
export function askHidden(question: string, noTerminalMessage: string): Promise<string> {
  if (!process.stdin.isTTY) fail(noTerminalMessage);

  process.stdout.write(question);
  const stdin = process.stdin;
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");

  return new Promise((resolve) => {
    let typed = "";
    stdin.on("data", function onKey(chunk: string) {
      for (const key of chunk) {
        if (key === "\r" || key === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onKey);
          process.stdout.write("\n");
          return resolve(typed);
        }
        if (key === "\u0003") process.exit(130); // Ctrl+C
        if (key === "\u007f") typed = typed.slice(0, -1); // Backspace
        else typed += key;
      }
    });
  });
}
