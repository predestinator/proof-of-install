import { HEX_KEY, judge } from "./record.js";

// Everything that talks to Forge comes in through `jira` and `store`, so the
// tests can hand in plain objects.

export const VERIFIED_STATUS = "Installed, verified";

export async function receiveFirstBoot(body, { store, jira, nowS }) {
  const deviceId = body?.record?.deviceId;
  const device = typeof deviceId === "string" ? await store.get(`device:${deviceId}`) : undefined;
  const existing = device ? await store.get(`boot:${device.issueKey}`) : undefined;
  const verdict = judge(body, device, existing, nowS);
  if (!verdict.ok) return verdict;

  const r = body.record;
  const saved = { ...r, signature: body.signature, receivedAt: nowS };
  await store.set(`boot:${r.issueKey}`, saved);
  await jira.comment(r.issueKey,
    `Device ${r.deviceId} booted at the site on ${new Date(r.bootedAt * 1000).toISOString()} ` +
    `(firmware ${r.firmware}, drawing ${r.currentMa} mA). Signature checked against the key registered for this job.`);
  const moved = await jira.transitionTo(r.issueKey, VERIFIED_STATUS);
  return { ok: true, status: 200, moved };
}

export async function registerDevice({ issueKey, deviceId, publicKey }, { store }) {
  if (!/^[A-Za-z0-9-]{4,40}$/.test(deviceId ?? "")) return { ok: false, reason: "Device ID should be 4 to 40 letters, digits or dashes." };
  const key = (publicKey ?? "").trim().toLowerCase();
  if (!HEX_KEY.test(key)) return { ok: false, reason: "Public key should be 64 hex characters (the device prints it on first flash)." };
  const taken = await store.get(`device:${deviceId}`);
  if (taken && taken.issueKey !== issueKey) return { ok: false, reason: `That device is already assigned to ${taken.issueKey}.` };
  await store.set(`device:${deviceId}`, { issueKey, publicKey: key });
  await store.set(`job:${issueKey}`, { deviceId });
  return { ok: true };
}

export async function panelState(issueKey, { store }) {
  const job = await store.get(`job:${issueKey}`);
  const boot = await store.get(`boot:${issueKey}`);
  return { deviceId: job?.deviceId ?? null, boot: boot ?? null };
}

// For the Rovo agent: install tickets from the last `days` days, each with
// whether a device has signed its first boot, grouped by installer.
export async function listInstalls(days, { store, jira }) {
  const issues = await jira.searchInstalls(days);
  const rows = [];
  for (const i of issues) {
    const job = await store.get(`job:${i.key}`);
    const boot = await store.get(`boot:${i.key}`);
    rows.push({
      key: i.key,
      summary: i.summary,
      installer: i.assignee ?? "unassigned",
      state: boot ? "verified" : job ? "waiting for first boot" : "no device registered",
      bootedAt: boot ? new Date(boot.bootedAt * 1000).toISOString() : null,
    });
  }
  const byInstaller = {};
  for (const r of rows) {
    byInstaller[r.installer] ??= { verified: 0, waiting: 0, noDevice: 0 };
    byInstaller[r.installer][r.state === "verified" ? "verified" : r.state === "waiting for first boot" ? "waiting" : "noDevice"] += 1;
  }
  return { days, installs: rows, byInstaller };
}
