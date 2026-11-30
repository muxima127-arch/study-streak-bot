# study-streak-bot

A Discord bot for people who study alone and want a small nudge: run focus sessions, keep a daily streak, and write a short plan for the day. State lives in SQLite, so it survives restarts, and any user can delete everything the bot knows about them with one command.

The business logic is plain TypeScript with no Discord dependency. The Discord layer is a thin adapter, so you can try the whole behavior with simulated events and no Discord server, token or network.

## What it does

| Command | Subcommands |
| --- | --- |
| `/focus` | `start [minutes]` (1 to 180, default 25), `stop`, `status` |
| `/streak` | `show`, `delete confirm:true` |
| `/plan` | `add text`, `list`, `done number`, `clear` |

Rules:

- A day counts toward the streak when you log at least `DAILY_GOAL_MINUTES` of focus (default 25).
- The streak is the run of qualifying days ending today. If today is not done yet, the run is counted up to yesterday and `/streak show` warns that it is at risk.
- `/focus stop` logs the elapsed time, capped at the length you planned. Forgetting to stop cannot inflate your numbers.
- A session that crosses midnight is split between the two days.
- The daily plan belongs to the current day. Tomorrow starts with an empty plan.

## Timezone used for streaks

One timezone for the whole bot, set with `STREAK_TZ` (an IANA name such as `Europe/Lisbon`). The default is `UTC`. A "day" is a calendar date in that timezone, so with the default a day ends at 00:00 UTC for every user. DST changes are handled by the platform `Intl` data.

Limits of this choice: it is not per user, and changing `STREAK_TZ` later does not re-bucket days that are already stored.

## Data and privacy

Stored per user, keyed only by the Discord user ID (no username, no message content beyond the plan text the user typed):

- seconds of focus per day,
- the currently running session (start time, planned minutes),
- plan items (text, done flag, day).

`/streak delete confirm:true` removes all of it for the caller, in one transaction, and replies privately with the counts. Without `confirm:true` nothing is deleted. Plan and deletion replies are ephemeral (only the caller sees them).

## Install

Requires Node 22.13 or newer. SQLite comes from the built-in `node:sqlite` module, so there is no native build step. It is marked experimental in Node, which is why the npm scripts pass `--disable-warning=ExperimentalWarning`.

```sh
npm ci
```

## Try it without Discord

```sh
npm run simulate
```

This replays `data/sample-events.json` (two users, 25 events, a fake clock, in-memory SQLite). To use your own events, pass a path: `npm run simulate -- my-events.json`. Real output of that command (first line and the last part; the full run is 25 events):

```text
Timezone: Europe/Lisbon, daily goal: 25m, events: 25
...
[2026-03-04T21:00:00Z] alice /focus start minutes:10
    Focus started: 10 min. Use /focus stop when you are done.
[2026-03-04T21:11:00Z] alice /focus stop
    Focus logged: 10m. Time past your planned length was not counted. Today: 10m of 25m goal.
[2026-03-04T21:12:00Z] alice /streak show
    Streak: 2 days (best: 2).
    Today: 10m of 25m goal.
    At risk: focus 15m more before midnight (Europe/Lisbon) to keep it.
[2026-03-04T22:00:00Z] alice /focus start minutes:20
    Focus started: 20 min. Use /focus stop when you are done.
[2026-03-04T22:20:00Z] alice /focus stop
    Focus logged: 20m. Today: 30m of 25m goal.
[2026-03-04T22:21:00Z] alice /streak show
    Streak: 3 days (best: 3).
    Today: 30m of 25m goal.
[2026-03-06T10:00:00Z] alice /streak show
    Streak: 0 days (best: 3).
    Today: 0s of 25m goal.
[2026-03-04T23:50:00Z] bob /focus start minutes:30
    Focus started: 30 min. Use /focus stop when you are done.
[2026-03-04T23:55:00Z] bob /focus start minutes:10
    You already have a focus session running (25m left). Use /focus stop to end it.
[2026-03-05T00:20:00Z] bob /focus stop
    Focus logged: 30m. Today: 20m of 25m goal.
[2026-03-05T00:21:00Z] bob /streak show
    Streak: 0 days (best: 0).
    Today: 20m of 25m goal.
[2026-03-05T00:22:00Z] bob /plan add text:xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
    Keep plan items under 100 characters.
[2026-03-05T00:23:00Z] bob /streak delete
    This permanently deletes your focus history, running session and plans. Run /streak delete with confirm set to true to proceed.
[2026-03-05T00:24:00Z] bob /streak delete confirm:true
    Deleted: 2 focus day(s), 0 running session(s), 0 plan item(s). Nothing about you is stored anymore.
[2026-03-05T00:25:00Z] bob /streak show
    Streak: 0 days (best: 0).
    Today: 0s of 25m goal.
```

Reading it: at 21:12 on 4 March alice has 10 minutes logged and the bot says her 2-day streak is at risk; after another 20 minutes the streak is 3 days. Bob's 30-minute session started at 23:50 and was split 10m / 20m across midnight; his second `/focus start` was refused; `/streak delete` without confirmation did nothing, with `confirm:true` it deleted his 2 days of history.

## Run the real bot

1. Create an application and bot in the Discord developer portal and invite it with the `applications.commands` scope.
2. Copy `.env.example` to `.env` and fill in your own values.
3. Register the slash commands once, then start the bot:

```sh
npm run register
npm start
```

Set `DISCORD_GUILD_ID` to register in one server (instant). Without it, commands are registered globally and can take a while to appear.

Settings (environment or `.env`): `DISCORD_TOKEN`, `DISCORD_APP_ID`, `DISCORD_GUILD_ID` (optional), `STREAK_TZ`, `DAILY_GOAL_MINUTES`, `DB_PATH`.

## Tests

```sh
npm run lint
npm run typecheck
npm run build
npm test
```

Tests use Node's built-in runner. They need no token, account or network. The persistence test writes a SQLite file in the OS temp directory, closes it, reopens it and checks the state, then removes it.

What is covered: day boundaries and DST, streak rules (gap, grace for today, inclusive goal, month and year boundaries), focus success and failure paths, midnight splitting, plan limits, deletion with and without confirmation, user isolation, restart persistence, config parsing, the Discord interaction mapping and the bundled simulation.

## Verified with mocks only

The Discord integration (`src/discord/main.ts`, `src/discord/register.ts`, `src/discord/definitions.ts`) has never been run against the real Discord API. It type-checks and lints, and the interaction mapping is tested with a hand-written fake interaction. Everything that talks to Discord is unverified until you run it with a real token.

## Limitations

- Single bot-wide timezone (see above).
- No reminders or notifications; the bot only answers commands.
- One running session per user. If the bot is down when a session ends, the time is still credited correctly on `/focus stop` because the session is stored with its start time.
- The streak only looks at stored daily totals; there is no per-session history table.
- `node:sqlite` is experimental in Node and its API may change.
- The CI workflow has not been run on GitHub; the same commands were run locally.

## Project layout

```text
src/core/        pure logic: time, streak, handler, config, store port, SQLite store
src/discord/     command definitions, interaction mapping, login, registration
src/simulate.ts  scripted replay with a fake clock
data/            sample events for the simulator
test/            node:test suites
```

## License

MIT, see `LICENSE`.
