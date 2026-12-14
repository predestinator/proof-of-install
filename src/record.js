import { createPublicKey, verify } from "node:crypto";

// The device signs exactly this string. Field order is fixed so the ESP32
// side can build it with snprintf and no JSON library.
export function signedText(r) {
  return ["poi1", r.deviceId, r.issueKey, r.firmware, r.currentMa, r.bootedAt].join("|");
}

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

export function publicKeyFromHex(hex) {
  return createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(hex, "hex")]), format: "der", type: "spki" });
}

export function signatureValid(record, signatureHex, publicKeyHex) {
  return verify(null, Buffer.from(signedText(record)), publicKeyFromHex(publicKeyHex), Buffer.from(signatureHex, "hex"));
}

// A powered, working install draws at least this much at first boot. Below it
// the device is probably running off USB on someone's desk.
export const MIN_LOAD_MA = 20;
const MAX_CLOCK_AHEAD_S = 10 * 60;
const MAX_AGE_S = 7 * 24 * 3600;

const HEX_KEY = /^[0-9a-f]{64}$/;
const HEX_SIG = /^[0-9a-f]{128}$/;

export function shapeProblem(body) {
  const r = body?.record;
  if (!r || typeof body.signature !== "string" || !HEX_SIG.test(body.signature)) return "missing record or signature";
  if (typeof r.deviceId !== "string" || !/^[A-Za-z0-9-]{4,40}$/.test(r.deviceId)) return "bad deviceId";
  if (typeof r.issueKey !== "string" || !/^[A-Z][A-Z0-9]+-\d+$/.test(r.issueKey)) return "bad issueKey";
  if (typeof r.firmware !== "string" || r.firmware.includes("|")) return "bad firmware";
  if (!Number.isInteger(r.currentMa) || !Number.isInteger(r.bootedAt)) return "currentMa and bootedAt must be integers";
  return null;
}

export { HEX_KEY };

// Returns { ok: true } or { ok: false, status, reason }.
export function judge(body, device, existing, nowS) {
  const shape = shapeProblem(body);
  if (shape) return { ok: false, status: 400, reason: shape };
  const r = body.record;
  if (!device) return { ok: false, status: 404, reason: "device not registered" };
  if (device.issueKey !== r.issueKey) return { ok: false, status: 409, reason: `device is assigned to ${device.issueKey}` };
  if (!signatureValid(r, body.signature, device.publicKey)) return { ok: false, status: 401, reason: "signature does not match device key" };
  if (existing) return { ok: false, status: 409, reason: "first boot already recorded" };
  if (r.bootedAt > nowS + MAX_CLOCK_AHEAD_S) return { ok: false, status: 422, reason: "boot time is in the future" };
  if (r.bootedAt < nowS - MAX_AGE_S) return { ok: false, status: 422, reason: "boot record older than 7 days" };
  if (r.currentMa < MIN_LOAD_MA) return { ok: false, status: 422, reason: `load current ${r.currentMa} mA is below ${MIN_LOAD_MA} mA` };
  return { ok: true };
}
