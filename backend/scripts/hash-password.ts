/**
 * Prints the env vars the editor needs: ADMIN_PASSWORD_HASH for the password you type,
 * and a freshly generated SESSION_SECRET.
 *
 *   npm run hash-password -w backend
 *   echo "my password" | npm run hash-password -w backend   (non-interactive)
 */
import { randomBytes } from "crypto";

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

console.log(`\nADMIN_PASSWORD_HASH=${await hashPassword(password)}`);
console.log(`SESSION_SECRET=${randomBytes(32).toString("base64url")}`);
