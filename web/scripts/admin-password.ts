/**
 * Makes the hash for the admin login. Nothing is saved or sent anywhere.
 *   npm run admin:password
 */
import { hashPassword } from "../lib/password";

const MIN_LENGTH = 12;

/** Reads a line without showing it. */
function askHidden(question: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) {
    console.error("Run this in a terminal window, so the password can be typed without being shown.");
    process.exit(1);
  }
  stdin.setRawMode(true); // before asking, so nothing typed early is shown
  stdout.write(question);
  stdin.setEncoding("utf8");
  stdin.resume();
  return new Promise(resolve => {
    let value = "";
    const onData = (chunk: string) => {
      if (chunk.startsWith("\u001b") && !chunk.startsWith("\u001b[200~")) return; // arrow keys
      for (const ch of chunk.replace(/\u001b\[20[01]~/g, "")) {
        if (ch === "\u0003") { stdout.write("\n"); process.exit(130); }
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          return resolve(value);
        }
        if (ch === "\u007f" || ch === "\b") value = [...value].slice(0, -1).join("");
        else if (ch >= " ") value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const password = await askHidden(`New admin password (at least ${MIN_LENGTH} characters, not shown): `);
  if (password.length < MIN_LENGTH) throw new Error(`Use at least ${MIN_LENGTH} characters.`);
  if (password !== (await askHidden("Type it again: "))) throw new Error("The two passwords don't match.");
  console.log("\nSet ADMIN_PASSWORD_HASH in Vercel to this whole line:\n");
  console.log(await hashPassword(password));
}

main().catch(err => { console.error(err instanceof Error ? err.message : err); process.exit(1); });
