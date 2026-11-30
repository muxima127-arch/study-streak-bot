import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type SimScenario, runScenario } from "../src/simulate.js";

const sample = JSON.parse(
  readFileSync(new URL("../data/sample-events.json", import.meta.url), "utf8"),
) as SimScenario;

test("bundled sample scenario runs end to end and is deterministic", () => {
  const a = runScenario(sample).join("\n");
  const b = runScenario(sample).join("\n");
  assert.equal(a, b);
  assert.match(a, /Streak: 3 days \(best: 3\)/);
  assert.match(a, /At risk: focus 15m more/);
  assert.match(a, /Deleted: 2 focus day\(s\)/);
});

test("a bad timestamp or timezone fails loudly", () => {
  assert.throws(() => runScenario({ ...sample, events: [{ at: "not-a-date", user: "u", command: "plan", sub: "list" }] }), /Bad timestamp/);
  assert.throws(() => runScenario({ ...sample, timezone: "Mars/Base" }), /Invalid timezone/);
});
