import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
try {
  const sql = neon(process.env.DATABASE_URL!);
  // Boundaries are defined in this project's schema, never taken from network input.
  const source = await readFile("schema.sql", "utf8");
  const statements = source
    .split(/^-- statement$/m)
    .slice(1)
    .map((s) => s.trim())
    .filter(Boolean);
  await sql.transaction(
    statements.map((statement) => sql.query(statement, [])),
  );
  console.log("ShieldProof schema applied.");
} catch {
  console.error(
    "Could not install schema. Check DATABASE_URL and database permissions.",
  );
  process.exitCode = 1;
}
