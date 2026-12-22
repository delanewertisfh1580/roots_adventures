# Puzzle and Inventory Fixture

An intentionally small game package used only by the automated tests. It proves that puzzle, exploration, inventory, statistics, localized catalog metadata, progress, and checkpoints work without any runtime code tied to a specific game identifier.

- `game.yaml` declares the package contract, starting state, capabilities, entry point, checkpoints, theme, and cover resource.
- `content/scenes.yaml` is the complete editable graph. Conditions and effects are declarative; content does not execute JavaScript.
- `assets/fixture-cover.svg` is the package-owned cover.

The fixture lives under `test/fixtures`, outside the `games/*` workspace, so it is never registered in the player catalog and never ships in the production bundle. The build smoke test fails if the package name appears in the bundle.

Validate the shipped packages from the repository root with `npm run validate:games`; run the full automated suite with `npm test`.
