import { generateKeyPairSync, sign } from "node:crypto";
import { signedText } from "../src/record.js";

export function makeDevice() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const publicHex = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
  return {
    publicHex,
    sign: (record) => ({ record, signature: sign(null, Buffer.from(signedText(record)), privateKey).toString("hex") }),
  };
}

export const NOW = 1_797_000_000;

export function record(overrides = {}) {
  return { deviceId: "PUMP-0007", issueKey: "SR-12", firmware: "pumpctl-1.4.2", currentMa: 180, bootedAt: NOW - 30, ...overrides };
}

export function memoryStore() {
  const m = new Map();
  return { get: async (k) => structuredClone(m.get(k)), set: async (k, v) => { m.set(k, structuredClone(v)); }, map: m };
}

export function fakeJira({ statuses = ["Installed, verified"], issues = [] } = {}) {
  const calls = [];
  return {
    calls,
    comment: async (key, text) => { calls.push(["comment", key, text]); },
    transitionTo: async (key, status) => { calls.push(["transition", key, status]); return statuses.includes(status); },
    searchInstalls: async (days) => { calls.push(["search", days]); return issues; },
  };
}
