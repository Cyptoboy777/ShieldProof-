import { connectTenant, ledger } from "../lib/t3-client";
import { saveCharges } from "../lib/db";
try {
  await saveCharges(await ledger(await connectTenant(), 50));
  console.log("Ledger synced.");
} catch {
  console.error("Sync failed. Check tenant and database access.");
  process.exitCode = 1;
}
