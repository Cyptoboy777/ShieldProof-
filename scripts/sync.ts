import { connectTenant, inspectLedger } from "../lib/t3-client";
import { saveCharges } from "../lib/db";
try {
  const { rows, reason, diagnostic } = await inspectLedger(
    await connectTenant(),
    50,
  );
  const inserted = await saveCharges(rows);
  console.log("T3 ledger", {
    matched: rows.length,
    inserted,
    reason,
    diagnostic,
  });
  if (!rows.length) process.exitCode = 2;
} catch {
  console.error("Sync failed. Check tenant and database access.");
  process.exitCode = 1;
}
