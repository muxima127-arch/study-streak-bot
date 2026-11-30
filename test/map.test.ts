import assert from "node:assert/strict";
import { test } from "node:test";
import { type InteractionLike, toCommandInput } from "../src/discord/map.js";

function fake(commandName: string, sub: string, values: Record<string, number | string | boolean>): InteractionLike {
  const pick = <T>(name: string, type: string): T | null =>
    name in values && typeof values[name] === type ? (values[name] as T) : null;
  return {
    commandName,
    user: { id: "123" },
    options: {
      getSubcommand: () => sub,
      getInteger: (n) => pick<number>(n, "number"),
      getString: (n) => pick<string>(n, "string"),
      getBoolean: (n) => pick<boolean>(n, "boolean"),
    },
  };
}

test("maps a Discord interaction to the bot input", () => {
  assert.deepEqual(toCommandInput(fake("focus", "start", { minutes: 40 })), {
    userId: "123",
    command: "focus",
    sub: "start",
    options: { minutes: 40, text: undefined, number: undefined, confirm: undefined },
  });
  assert.equal(toCommandInput(fake("streak", "delete", { confirm: true }))?.options.confirm, true);
});

test("returns null for commands this bot does not own", () => {
  assert.equal(toCommandInput(fake("ping", "x", {})), null);
});
