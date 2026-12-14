// Pretends to be an installed device booting for the first time.
//
//   node sim/device.js key                      prints this device's public key
//   node sim/device.js boot SR-12 [mA] [url]    prints the signed record, and POSTs it if a URL is given
//
// The private key lives in sim/device-key.json (not committed).
import { generateKeyPairSync, createPrivateKey, sign } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { signedText } from "../src/record.js";

const KEY_FILE = new URL("./device-key.json", import.meta.url);
const DEVICE_ID = process.env.DEVICE_ID ?? "PUMP-0007";

function loadKey() {
  if (!existsSync(KEY_FILE)) {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    writeFileSync(KEY_FILE, JSON.stringify({
      privateKey: privateKey.export({ format: "der", type: "pkcs8" }).toString("hex"),
      publicKey: publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex"),
    }));
  }
  const k = JSON.parse(readFileSync(KEY_FILE));
  return { publicKey: k.publicKey, privateKey: createPrivateKey({ key: Buffer.from(k.privateKey, "hex"), format: "der", type: "pkcs8" }) };
}

const [cmd, issueKey, mA = "180", url] = process.argv.slice(2);
const { publicKey, privateKey } = loadKey();

if (cmd === "key") {
  console.log(`device ${DEVICE_ID}\npublic key ${publicKey}`);
} else if (cmd === "boot" && issueKey) {
  const record = { deviceId: DEVICE_ID, issueKey, firmware: "pumpctl-1.4.2", currentMa: Number(mA), bootedAt: Math.floor(Date.now() / 1000) };
  const body = { record, signature: sign(null, Buffer.from(signedText(record)), privateKey).toString("hex") };
  console.log(JSON.stringify(body, null, 2));
  if (url) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    console.log(res.status, await res.text());
  }
} else {
  console.log("usage: node sim/device.js key | boot <ISSUE-KEY> [mA] [webtrigger url]");
}
