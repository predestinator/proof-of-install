import Resolver from "@forge/resolver";
import { store } from "./forge.js";
import { panelState, registerDevice } from "./installs.js";

const resolver = new Resolver();

resolver.define("state", ({ context }) => panelState(context.extension.issue.key, { store }));

resolver.define("register", ({ payload, context }) =>
  registerDevice({ ...payload, issueKey: context.extension.issue.key }, { store }));

export const handler = resolver.getDefinitions();
