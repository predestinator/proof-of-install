import { jira, store } from "./forge.js";
import { receiveFirstBoot } from "./installs.js";

export async function run(request) {
  let body;
  try {
    body = JSON.parse(request.body);
  } catch {
    return reply(400, { ok: false, reason: "body is not JSON" });
  }
  const result = await receiveFirstBoot(body, { store, jira, nowS: Math.floor(Date.now() / 1000) });
  return reply(result.status, result);
}

function reply(statusCode, payload) {
  return { statusCode, headers: { "Content-Type": ["application/json"] }, body: JSON.stringify(payload) };
}
