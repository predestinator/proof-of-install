import { jira, store } from "./forge.js";
import { listInstalls as list } from "./installs.js";

export async function listInstalls(payload) {
  const days = Number.isInteger(payload?.days) && payload.days > 0 ? Math.min(payload.days, 90) : 7;
  return list(days, { store, jira });
}
