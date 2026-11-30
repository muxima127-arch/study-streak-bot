# Contributing

Thanks for looking. The project is small, so the rules are short.

## Setup

```sh
npm ci
npm run lint && npm run typecheck && npm test
```

Node 22.13 or newer is required (the bot uses the built-in `node:sqlite`). No Discord account or token is needed to work on the logic or run the tests.

## Where things go

- `src/core/`: business logic. No Discord imports, no `Date.now()`, no file or network access outside `sqlite-store.ts`. Time comes in through the injected `now` function.
- `src/discord/`: thin glue only (command definitions, interaction mapping, login). If you are writing an `if` about streaks or plans here, it belongs in `src/core/`.
- `test/`: `node:test` files. Tests must not need keys, accounts or network.

## Pull requests

- One change per PR, with a test for the behavior you changed (success, failure and an edge case where it makes sense).
- Keep `npm run lint`, `npm run typecheck`, `npm run build` and `npm test` green.
- Do not commit `.env`, database files or tokens. `.env.example` holds fictitious values only.
- Anything that changes what personal data is stored must update the "Data and privacy" section of the README and keep `/streak delete` complete.
