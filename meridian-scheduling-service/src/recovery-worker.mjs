import { assertSafeQAMode } from "./safe-mode.mjs";

export async function recoveryTick({ pool, env = process.env }) {
  assertSafeQAMode(env);
  await pool.query("SELECT 1");
  return { processed: 0, state: "SAFE_MODE_NOOP" };
}
