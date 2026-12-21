# Immersive tavern menu spike

A standalone full-screen menu experiment with three independently runnable renderers: PixiJS, Phaser, and DOM/CSS. **DOM/CSS is the selected direction** for the menu and current text-and-choice gameplay UI: it delivers the approved tavern/book experience without adding a rendering engine to production. PixiJS and Phaser remain available here strictly as comparison builds. Every preview uses the same data-driven flow: a vertical set of story ribbons represents separate stories; selecting one opens the illustrated book, with that story's checkpoint pages represented by small bookmarks in its index. Root Adventures is populated with all 16 checkpoint IDs, chapter names, extracts, and matching location illustrations from the existing story/location source data. The other two stories remain illustrative placeholders.

The book preserves the tavern's warm, diegetic presentation, room ambience, bespoke per-story musical motif, and a pronounced cover/page-opening transition. Checkpoint changes update the page art and text and animate the page. The menu and data are an isolated spike; this does not migrate the main Roots Adventures game.

The complete click-through journey is available from the menu entry: choose **Приключения Рутса**, select one of its sixteen chapter bookmarks, and press **Начать эту главу** to enter the swipe-driven gameplay at that exact checkpoint. **Летопись** is opened by its own bookmark inside the book and reveals an illustrated page-turn spread. It lists only author-marked key decisions, with the scene/chapter and selected localized choice, stored locally under that story's own game ID. The gameplay navigation opens the same ledger page. The two placeholder stories remain menu-only demos and have separate empty ledgers.

The gameplay screen is also directly available at `/gameplay.html`. It uses the actual branching story graph and location art, native Canvas 2D for the atmospheric scene/light, and one tall illustrated book page as the swipe surface. The full-screen backdrop is a blurred version of that page's illustration. There are no choice buttons: branch descriptions sit outside the page, on the side of the swipe that selects them. The book spine sits beneath the leaf, while the leaf itself can slide beyond the book and leave the viewport. Drag and swipe the page left/right/up/down; the whole page slides out in the swipe direction while the next page rises from below, from underneath it (arrow keys are the accessible fallback). No page-turn/3D flip animation. Since current story nodes have two branches, left/up select the first branch and right/down the second; non-choice pages continue in any direction. This keeps the interaction tactile without adding PixiJS/Phaser or replacing the main game.

## Run the previews

From the repository root, start the complete integrated flow in one terminal:

```sh
npm --prefix spikes/immersive-menu run dev:full
```

Open the root page on port 4177, then choose **Приключения Рутса** → a chapter bookmark → **Начать эту главу**. Statistics can be opened from the menu or gameplay navigation.

To compare the standalone renderer experiments, start each in a separate terminal:

```sh
npm --prefix spikes/immersive-menu run dev:pixi
npm --prefix spikes/immersive-menu run dev:phaser
npm --prefix spikes/immersive-menu run dev:dom
npm --prefix spikes/immersive-menu run dev:gameplay
```

The menu Vite servers bind to `0.0.0.0` on ports 4173, 4174, and 4175 respectively. Each is a separate full-screen preview, not a renderer switcher. The additional gameplay preview listens on port 4176; visit `/gameplay.html` for the narrative scene and choice sample.

## Verify

```sh
npm --prefix spikes/immersive-menu run typecheck
npm --prefix spikes/immersive-menu test
VITE_RENDERER=pixi npm --prefix spikes/immersive-menu run build
VITE_RENDERER=phaser npm --prefix spikes/immersive-menu run build
VITE_RENDERER=dom npm --prefix spikes/immersive-menu run build
```
