import { createPool } from "./db.mjs";
import { recoveryTick } from "./recovery-worker.mjs";
import { assertSafeQAMode } from "./safe-mode.mjs";

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function main() {
  assertSafeQAMode();
  const pool = createPool();
  let stopping = false;
  process.once("SIGTERM", () => { stopping = true; });
  process.once("SIGINT", () => { stopping = true; });

  try {
    console.info("scheduling_recovery_worker_started", { mode: "qa-safe", calendarWrites: false });
    while (!stopping) {
      try {
        await recoveryTick({ pool });
      } catch {
        console.error("scheduling_recovery_worker_check_failed");
      }
      if (!stopping) await delay(30_000);
    }
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error("scheduling_recovery_worker_start_failed");
  process.exitCode = 1;
});
