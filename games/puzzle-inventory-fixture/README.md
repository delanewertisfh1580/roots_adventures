# Puzzle and Inventory Demo

An intentionally small playable package used to prove that puzzle, exploration, inventory, statistics, localized catalog metadata, progress, and checkpoints work without Roots-specific runtime code.

- `game.yaml` declares the package contract, starting state, capabilities, entry point, checkpoints, theme, and cover resource.
- `content/scenes.yaml` is the complete editable graph. Conditions and effects are declarative; content does not execute JavaScript.
- `assets/fixture-cover.svg` is the package-owned cover.

The demo is registered in the shared player catalog so the end-to-end path can exercise package selection, play, save/resume, and per-game isolation. It is deliberately presented as a compact mechanics example, not as a second literary campaign.

Validate all registered packages from the repository root with `npm run validate:games`; run the full automated suite with `npm test`.
