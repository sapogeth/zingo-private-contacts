// Raw, revision-specific JSON is authoritative. Materialize offline HTML and copy.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const root = resolve(__dirname, "../..");
const read = (file) => fs.readFileSync(resolve(root, file), "utf8");
const data = (name) => JSON.parse(read("demo/data/" + name + "-16404c03.json"));
const bench = data("bench"),
  snap = data("snap"),
  main = data("main"),
  test = data("test");
const sha = bench.environment.commit;
assert.equal(bench.environment.workingTree, "clean");
assert.equal(snap.metadata.baseCommit, sha);
for (const run of [main, test]) {
  assert.equal(run.status, "PASS");
  assert.equal(run.commit, sha);
  assert.equal(run.workingTree, "clean");
  assert.equal(run.transport, "nym");
  assert.equal(run.broadcast, false);
  for (const snapshot of run.snapshots) {
    assert.equal(snapshot.requests, 1);
    assert.equal(snapshot.validatedRecords, run.snapshots[0].validatedRecords);
  }
}
const contacts = snap.contacts[100];
const stages = bench.stages;
const times = {
  signature: stages.nativeSignature,
  stage: stages.stagedUpdate,
  initial: contacts.initial,
  unchanged: contacts.unchanged,
  changed: contacts.changed,
};
const names = {
  signature: "Bonsai verification",
  stage: "Full staging",
  initial: "Initial snapshot",
  unchanged: "Unchanged",
  changed: "Changed",
};
const values = {
  main: main.snapshots[0].validatedRecords,
  test: test.snapshots[0].validatedRecords,
  unique: snap.contacts[10000].uniqueInitialAddresses.toLocaleString("en-US"),
  queries: JSON.parse(read("demo/data/business.json")).aggregate.additionalResolverQueries,
};
for (const [name, stage] of Object.entries(times)) values[name] = stage.medianMs.toFixed(3) + " ms";
function chart(list) {
  const ids = list.split(",");
  const max = Math.max(...ids.map((id) => times[id].medianMs));
  return ids
    .map(
      (id) =>
        `<label>${names[id]} <b>${values[id]}</b><meter min="0" max="${max}" value="${times[id].medianMs}"></meter></label>`,
    )
    .join("");
}
function update(file, content) {
  if (process.argv.includes("--write")) fs.writeFileSync(resolve(root, file), content);
  else assert.equal(content, read(file), "Stale recorded values in " + file);
}
const html = read("demo/index.html");
assert.ok(html.includes('data-chart="signature,stage"'));
update(
  "demo/index.html",
  html
    .replace(/data-value="(\w+)">[^<]*/g, (_, key) => `data-value="${key}">${values[key]}`)
    .replace(/data-chart="([a-z,]+)">[\s\S]*?<\/div>/g, (_, list) => `data-chart="${list}">${chart(list)}</div>`),
);
const summary = `Recorded on ${sha.slice(0, 8)} · ${values.main} Mainnet and ${values.test} Testnet records through Nym, one request per snapshot. Synthetic Apple M1 medians over ${bench.measuredSamples} samples were ${values.signature} for native Bonsai verification and ${values.stage} for in-memory staging.`;
for (const file of ["README.md", "docs/telegram-submission.md"]) {
  const original = read(file);
  assert.ok(original.includes("<!-- results -->"));
  update(
    file,
    original.replace(/<!-- results -->[\s\S]*?<!-- end results -->/, `<!-- results -->${summary}<!-- end results -->`),
  );
}
console.log(summary);
