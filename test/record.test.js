import assert from "node:assert/strict";
import { test } from "node:test";
import { judge, signatureValid, signedText } from "../src/record.js";
import { makeDevice, NOW, record } from "./helpers.js";

const dev = makeDevice();
const device = { issueKey: "SR-12", publicKey: dev.publicHex };

test("signed text has a fixed field order the firmware can build with snprintf", () => {
  assert.equal(signedText(record()), "poi1|PUMP-0007|SR-12|pumpctl-1.4.2|180|1796999970");
});

test("a good first boot passes", () => {
  assert.deepEqual(judge(dev.sign(record()), device, undefined, NOW), { ok: true });
});

test("changing any signed field after signing breaks the signature", () => {
  for (const change of [{ currentMa: 900 }, { bootedAt: NOW - 10 }, { firmware: "x" }, { issueKey: "SR-13" }]) {
    const body = dev.sign(record());
    body.record = { ...body.record, ...change };
    const d = { ...device, issueKey: body.record.issueKey };
    assert.equal(judge(body, d, undefined, NOW).status, 401, JSON.stringify(change));
  }
});

test("a different device's key is rejected", () => {
  const other = makeDevice();
  assert.equal(signatureValid(record(), other.sign(record()).signature, dev.publicHex), false);
  assert.equal(judge(other.sign(record()), device, undefined, NOW).status, 401);
});

test("unknown device, wrong job and replay", () => {
  const body = dev.sign(record());
  assert.equal(judge(body, undefined, undefined, NOW).status, 404);
  assert.match(judge(body, { ...device, issueKey: "SR-99" }, undefined, NOW).reason, /SR-99/);
  assert.equal(judge(body, device, { bootedAt: NOW - 3600 }, NOW).reason, "first boot already recorded");
});

test("clock and load checks", () => {
  assert.equal(judge(dev.sign(record({ bootedAt: NOW + 3600 })), device, undefined, NOW).reason, "boot time is in the future");
  assert.equal(judge(dev.sign(record({ bootedAt: NOW + 60 })), device, undefined, NOW).ok, true);
  assert.match(judge(dev.sign(record({ bootedAt: NOW - 8 * 86400 })), device, undefined, NOW).reason, /older than 7 days/);
  assert.match(judge(dev.sign(record({ currentMa: 4 })), device, undefined, NOW).reason, /below 20 mA/);
});

test("malformed bodies get a 400 before any crypto", () => {
  const good = dev.sign(record());
  const bad = [
    {},
    { record: good.record },
    { ...good, signature: "zz" },
    { ...good, record: { ...good.record, issueKey: "sr-12" } },
    { ...good, record: { ...good.record, firmware: "a|b" } },
    { ...good, record: { ...good.record, currentMa: "180" } },
  ];
  for (const b of bad) assert.equal(judge(b, device, undefined, NOW).status, 400, JSON.stringify(b).slice(0, 80));
});
