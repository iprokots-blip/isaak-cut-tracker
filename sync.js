// Journal only local log changes. A stale tab must never replace another device's diary.
let knownLogs = new Map(),
  pendingLogs = new Map();
const journalKey = () => "lyse.logs." + user.id + ".";
const indexLogs = (logs) => new Map(logs.map((log) => [String(log.id), log]));

function combineLogs(remote, changes) {
  const logs = remote.filter((log) => !changes.has(String(log.id)));
  for (const log of changes.values()) if (log) logs.push(log);
  return logs;
}

function restoreLogs() {
  pendingLogs = new Map();
  const prefix = journalKey();
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(prefix))
      pendingLogs.set(
        key.slice(prefix.length),
        JSON.parse(localStorage.getItem(key)),
      );
  }
  state.logs = combineLogs(state.logs || [], pendingLogs);
  knownLogs = indexLogs(state.logs);
  return pendingLogs.size > 0;
}

function queueLog(id, value) {
  pendingLogs.set(id, value);
  try {
    localStorage.setItem(journalKey() + id, JSON.stringify(value));
  } catch (error) {
    console.warn("Local diary backup unavailable", error);
  }
}

function recordLogs() {
  const next = indexLogs(state.logs);
  for (const [id, log] of next) if (!knownLogs.has(id)) queueLog(id, log);
  for (const id of knownLogs.keys()) if (!next.has(id)) queueLog(id, null);
  knownLogs = next;
}

async function writeSnapshot(snapshot) {
  const path = "/rest/v1/app_state?user_id=eq." + encodeURIComponent(user.id);
  const changes = new Map(pendingLogs);
  const [row] = await jsonFetch(
    path + "&select=updated_at,state->logs",
    { cache: "no-store" },
    true,
  );
  if (!row) throw Error("Missing account record");
  snapshot.logs = combineLogs(row.logs || [], changes);
  const match =
    row.updated_at == null
      ? "is.null"
      : "eq." + encodeURIComponent(row.updated_at);
  const updated = await jsonFetch(
    path + "&updated_at=" + match + "&select=updated_at",
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        state: snapshot,
        updated_at: new Date().toISOString(),
      }),
    },
    true,
  );
  if (!updated?.length) throw Error("Concurrent update, retrying");
  for (const [id, value] of changes) {
    if (pendingLogs.get(id) !== value) continue;
    pendingLogs.delete(id);
    const key = journalKey() + id;
    if (localStorage.getItem(key) === JSON.stringify(value))
      localStorage.removeItem(key);
  }
  const logs = combineLogs(snapshot.logs, pendingLogs);
  const changed = JSON.stringify(logs) !== JSON.stringify(state.logs);
  state.logs = logs;
  knownLogs = indexLogs(logs);
  if (changed) renderToday();
}
