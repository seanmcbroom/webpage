/**
 * Prints the env vars the editor needs: ADMIN_PASSWORD_HASH for the password you type,
 * and a freshly generated SESSION_SECRET.
 *
 *   npm run hash-password -w backend
 *   echo "my password" | npm run hash-password -w backend   (non-interactive)
 *
 * With --save it writes them to backend/.env instead (for local development):
 *
 *   npm run set-password -w backend
 */
import { randomBytes } from "crypto";
import fs from "fs";
import { fileURLToPath } from "url";

import { hashPassword } from "../src/auth/password.js";

function readHidden(prompt: string): Promise<string> {
  const { stdin, stdout } = process;

  return new Promise((resolve, reject) => {
    if (!stdin.isTTY) {
      // Piped input: read it all, use the first line
      let data = "";

      stdin.setEncoding("utf8");
      stdin.on("data", (chunk) => (data += chunk));
      stdin.on("end", () => resolve(data.split(/\r?\n/)[0] ?? ""));
      stdin.on("error", reject);

      return;
    }

    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();

    let value = "";
    const onData = (input: string) => {
      for (const char of input) {
        if (char === "\r" || char === "\n" || char === "\u0004") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          resolve(value);

          return;
        }

        if (char === "\u0003") {
          stdout.write("\n");
          process.exit(130);
        }

        if (char === "\u007f" || char === "\b") {
          value = value.slice(0, -1);
        } else {
          value += char;
        }
      }
    };

    stdin.on("data", onData);
  });
}

/** Replace the variables in backend/.env (or add them), keeping its other lines */
function saveEnv(values: Record<string, string>): void {
  const file = fileURLToPath(new URL("../.env", import.meta.url));
  const lines = fs.existsSync(file)
    ? fs.readFileSync(file, "utf8").trimEnd().split(/\r?\n/)
    : [];

  for (const [key, value] of Object.entries(values)) {
    const index = lines.findIndex((line) => line.startsWith(`${key}=`));

    if (index === -1) lines.push(`${key}=${value}`);
    else lines[index] = `${key}=${value}`;
  }

  fs.writeFileSync(file, `${lines.join("\n").trimStart()}\n`);
}

const password = await readHidden("Editor password: ");

if (password.length < 12) {
  console.error("Use at least 12 characters.");
  process.exit(1);
}

if (process.stdin.isTTY) {
  const again = await readHidden("Repeat password: ");

  if (again !== password) {
    console.error("Passwords don't match.");
    process.exit(1);
  }
}

const env = {
  ADMIN_PASSWORD_HASH: await hashPassword(password),
  SESSION_SECRET: randomBytes(32).toString("base64url"),
};

if (process.argv.includes("--save")) {
  saveEnv(env);
  console.log(
    "\nSaved to backend/.env. Sign in at http://localhost:5173/admin",
  );
} else {
  console.log();

  for (const [key, value] of Object.entries(env)) {
    console.log(`${key}=${value}`);
  }

  // stderr, so the output can still be redirected to a file
  console.error(
    "\nNothing was saved. To set the password on this computer, run:\n  npm run set-password -w backend",
  );
}
