// The whole flow without an Atlassian site: Jira and Forge storage are
// replaced by in-memory stand-ins that print what the real app would do.
//
//   node sim/demo.js
import { generateKeyPairSync, sign } from "node:crypto";
import { listInstalls, receiveFirstBoot, registerDevice } from "../src/installs.js";
import { signedText } from "../src/record.js";

const db = new Map();
const store = { get: async (k) => db.get(k), set: async (k, v) => { db.set(k, v); } };
const jira = {
  comment: async (key, text) => console.log(`  [jira] comment on ${key}: ${text}`),
  transitionTo: async (key, status) => { console.log(`  [jira] ${key} -> ${status}`); return true; },
  searchInstalls: async () => [
    { key: "SR-12", summary: "Pump controller, ground tank", assignee: "Ganesh" },
    { key: "SR-14", summary: "Porch bulb", assignee: "Ganesh" },
    { key: "SR-15", summary: "Overhead tank float switch", assignee: "Imran" },
  ],
};

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const pub = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
const now = Math.floor(Date.now() / 1000);
const boot = (record, key = privateKey) => ({ record, signature: sign(null, Buffer.from(signedText(record)), key).toString("hex") });

console.log("1. Office links device PUMP-0007 to SR-12 in the issue panel");
console.log(" ", await registerDevice({ issueKey: "SR-12", deviceId: "PUMP-0007", publicKey: pub }, { store }));
await registerDevice({ issueKey: "SR-14", deviceId: "BULB-0101", publicKey: "b".repeat(64) }, { store });

console.log("\n2. Someone tries to close the job from a laptop with a made-up record");
const fake = generateKeyPairSync("ed25519").privateKey;
console.log(" ", await receiveFirstBoot(boot({ deviceId: "PUMP-0007", issueKey: "SR-12", firmware: "pumpctl-1.4.2", currentMa: 180, bootedAt: now }, fake), { store, jira, nowS: now }));

console.log("\n3. Device powers up at the site with the pump on its line");
const real = { deviceId: "PUMP-0007", issueKey: "SR-12", firmware: "pumpctl-1.4.2", currentMa: 2140, bootedAt: now };
console.log(" ", await receiveFirstBoot(boot(real), { store, jira, nowS: now + 2 }));

console.log("\n4. It reboots after a power cut and reports again");
console.log(" ", await receiveFirstBoot(boot({ ...real, bootedAt: now + 600 }), { store, jira, nowS: now + 602 }));

console.log("\n5. Rovo agent asks: what's still open this week?");
console.log(JSON.stringify(await listInstalls(7, { store, jira }), null, 2));
