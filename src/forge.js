import api, { route, storage } from "@forge/api";

export const store = {
  get: (key) => storage.get(key),
  set: (key, value) => storage.set(key, value),
};

export const jira = {
  async comment(issueKey, text) {
    await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        body: { type: "doc", version: 1, content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
      }),
    });
  },

  // Returns true if the issue moved. If the workflow has no transition to
  // that status, the comment stays and the ticket is left for a person.
  async transitionTo(issueKey, statusName) {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`);
    const { transitions } = await res.json();
    const t = transitions.find((x) => x.to?.name === statusName);
    if (!t) return false;
    const done = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transition: { id: t.id } }),
    });
    return done.ok;
  },

  async searchInstalls(days) {
    const jql = `labels = install AND created >= -${days}d ORDER BY created DESC`;
    const res = await api.asApp().requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=summary,assignee&maxResults=100`);
    const { issues } = await res.json();
    return issues.map((i) => ({ key: i.key, summary: i.fields.summary, assignee: i.fields.assignee?.displayName }));
  },
};
