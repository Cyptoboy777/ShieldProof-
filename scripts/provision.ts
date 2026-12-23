import { connectTenant, mapTail } from "../lib/t3-client";
import { ids } from "../lib/skills/types";
try {
  const { tenant } = await connectTenant();
  for (const id of ids) {
    const tail = mapTail(id);
    await tenant.maps.create({
      tail,
      visibility: "private",
      readers: { only: [] },
      writers: { only: [] },
    });
    console.log("Created private map", tail);
  }
} catch {
  console.error(
    "Provisioning stopped. Check tenant access, network, credits and existing maps.",
  );
  process.exitCode = 1;
}
