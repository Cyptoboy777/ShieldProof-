import { pathToFileURL } from "node:url";
import { limit } from "../lib/shield";
import { redact } from "../lib/plugin";
export { redact, shield, skills } from "../lib/plugin";
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    let text = "";
    process.stdin.setEncoding("utf8");
    for await (const chunk of process.stdin) {
      text += chunk;
      if (text.length > limit) throw Error();
    }
    const result = await redact(
      text,
      process.argv[2],
      process.argv[3],
      process.env.SHIELD_T3_BEARER,
    );
    console.log(JSON.stringify(result, null, 2));
  } catch {
    console.error(
      "Local scan or verification failed. Check skill, input size, endpoint and credentials.",
    );
    process.exitCode = 1;
  }
}
