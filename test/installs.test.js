import assert from "node:assert/strict";
import { test } from "node:test";
import { listInstalls, panelState, receiveFirstBoot, registerDevice } from "../src/installs.js";
import { fakeJira, makeDevice, memoryStore, NOW, record } from "./helpers.js";

async function linked() {
  const dev = makeDevice();
  const store = memoryStore();
  const res = await registerDevice({ issueKey: "SR-12", deviceId: "PUMP-0007", publicKey: dev.publicHex.toUpperCase() }, { store });
  assert.deepEqual(res, { ok: true });
  return { dev, store };
}

test("first boot comments on the ticket, moves it and stores the record", async () => {
  const { dev, store } = await linked();
  const jira = fakeJira();
  const res = await receiveFirstBoot(dev.sign(record()), { store, jira, nowS: NOW });
  assert.deepEqual(res, { ok: true, status: 200, moved: true });
  assert.equal(jira.calls[0][0], "comment");
  assert.match(jira.calls[0][2], /PUMP-0007 booted .* drawing 180 mA/);
  assert.deepEqual(jira.calls[1], ["transition", "SR-12", "Installed, verified"]);
  const state = await panelState("SR-12", { store });
  assert.equal(state.deviceId, "PUMP-0007");
  assert.equal(state.boot.currentMa, 180);
});

test("a second boot of the same device does not touch the ticket again", async () => {
  const { dev, store } = await linked();
  const jira = fakeJira();
  await receiveFirstBoot(dev.sign(record()), { store, jira, nowS: NOW });
  const again = await receiveFirstBoot(dev.sign(record({ bootedAt: NOW })), { store, jira, nowS: NOW + 60 });
  assert.equal(again.status, 409);
  assert.equal(jira.calls.length, 2);
});

test("workflow without the verified status still records and comments", async () => {
  const { dev, store } = await linked();
  const jira = fakeJira({ statuses: [] });
  const res = await receiveFirstBoot(dev.sign(record()), { store, jira, nowS: NOW });
  assert.equal(res.moved, false);
  assert.ok(store.map.has("boot:SR-12"));
});

test("rejected boots leave no trace", async () => {
  const { store } = await linked();
  const jira = fakeJira();
  const res = await receiveFirstBoot(makeDevice().sign(record()), { store, jira, nowS: NOW });
  assert.equal(res.status, 401);
  assert.equal(jira.calls.length, 0);
  assert.equal(store.map.has("boot:SR-12"), false);
});

test("registering checks the key and refuses a device already on another job", async () => {
  const { store } = await linked();
  assert.match((await registerDevice({ issueKey: "SR-13", deviceId: "PUMP-0007", publicKey: "a".repeat(64) }, { store })).reason, /SR-12/);
  assert.match((await registerDevice({ issueKey: "SR-13", deviceId: "PUMP-0008", publicKey: "abc" }, { store })).reason, /64 hex/);
  assert.match((await registerDevice({ issueKey: "SR-13", deviceId: "x", publicKey: "a".repeat(64) }, { store })).reason, /Device ID/);
});

test("Rovo listing groups jobs by installer", async () => {
  const { dev, store } = await linked();
  await registerDevice({ issueKey: "SR-14", deviceId: "BULB-0101", publicKey: "b".repeat(64) }, { store });
  await receiveFirstBoot(dev.sign(record()), { store, jira: fakeJira(), nowS: NOW });
  const jira = fakeJira({ issues: [
    { key: "SR-12", summary: "Pump controller, Bhalerao house", assignee: "Ganesh" },
    { key: "SR-14", summary: "Porch bulb", assignee: "Ganesh" },
    { key: "SR-15", summary: "Overhead tank float", assignee: "Imran" },
  ] });
  const out = await listInstalls(7, { store, jira });
  assert.deepEqual(out.installs.map((i) => i.state), ["verified", "waiting for first boot", "no device registered"]);
  assert.deepEqual(out.byInstaller, { Ganesh: { verified: 1, waiting: 1, noDevice: 0 }, Imran: { verified: 0, waiting: 0, noDevice: 1 } });
  assert.deepEqual(jira.calls, [["search", 7]]);
});
