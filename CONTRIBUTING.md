# Contributing to Pebble Agents

Thanks for your interest in Pebble Agents. Bug reports, fixes, docs and new packs are all welcome.

## Find something to do

Issues are sorted by level:

- [`good first issue`](https://github.com/pebble-agents/pebble-agents/labels/good%20first%20issue): beginner. Small, clear tasks.
- [`intermediate`](https://github.com/pebble-agents/pebble-agents/labels/intermediate): medium-sized. Some experience helps.
- [`advanced`](https://github.com/pebble-agents/pebble-agents/labels/advanced): larger work. Share your plan in the issue first.

Comment on one before you start so two people don't do the same work. For a
large change, open an issue first so we can agree on the approach.

## Set up

You need Node 22.19+ (`.nvmrc` pins 24) and pnpm 10. Fork the repo, then:

```bash
git clone https://github.com/YOUR-USERNAME/pebble-agents.git
cd pebble-agents
nvm use
pnpm install
pnpm dev
```

This runs Pebble Agents in a browser at http://localhost:1620, which is enough for most
UI work. Native features (the terminal, desktop control, phone bots) need the
Rust toolchain and `pnpm desktop`.

[ARCHITECTURE.md](ARCHITECTURE.md) explains the modules and their boundaries.

## Before you open a pull request

```bash
pnpm check
```

If you changed anything in `src-tauri/`, also run:

```bash
mkdir -p dist
cd src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test --locked
```

- Keep each pull request to one change, and link its issue.
- Add a test when you fix a bug or change logic.
- Include a screenshot for UI changes.
- Leave version numbers alone; the maintainer handles releases.

## Report a bug

[Open an issue](https://github.com/pebble-agents/pebble-agents/issues/new) with your
macOS and Pebble Agents versions, the steps to reproduce it, and what you expected.
Remove API keys, bot tokens and private chats from logs and screenshots.

## License

Contributions are licensed under the project's [MIT License](LICENSE).
