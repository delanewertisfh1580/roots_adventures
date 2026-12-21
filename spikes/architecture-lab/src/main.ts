import type { Application } from 'pixi.js';
import type { Game as PhaserGame } from 'phaser';
import { parse, stringify } from 'yaml';
import './style.css';

const artUrl = new URL('../../../assets/menu-scene.jpg', import.meta.url).href;
const root = document.querySelector<HTMLDivElement>('#app')!;

root.innerHTML = `
  <header class="lab-head">
    <a class="lab-brand" href="#menu"><span class="brand-mark">✦</span><span>ROOTS <i>ARCHITECTURE LAB</i></span></a>
    <nav class="lab-nav" aria-label="Разделы прототипа">
      <button class="nav-tab active" data-view="menu">МЕНЮ · 2D КАМЕРА</button>
      <button class="nav-tab" data-view="editor">РЕДАКТОР · ГРАФ ИСТОРИИ</button>
    </nav>
    <div class="lab-badge"><i></i> SPIKE 00 · НЕ PRODUCTION</div>
  </header>
  <main>
    <section id="menu-view" class="view active">
      <div class="intro-row">
        <div><p class="eyebrow">ТЕХНИЧЕСКИЙ ПРОТОТИП · ОДНА СЦЕНА, ТРИ ПОДХОДА</p><h1>Оживить <em>историю</em></h1></div>
        <p class="intro-copy">Одинаковая иллюстрация, композиция и действия — сравниваем только способ рендера. Наведи курсор или двигай устройство: сцена реагирует камерой.</p>
      </div>
      <div class="lab-grid">
        <section class="stage-card" aria-label="Интерактивная сцена меню">
          <div class="stage-topline"><span><b class="live-dot"></b> ПРОЛОГ · БАРТЕЙМЕР</span><span class="engine-label" id="engine-label">PIXIJS · WEBGL</span></div>
          <div id="stage" class="stage">
            <div class="scene-fallback" aria-hidden="true"></div>
            <div id="render-target" class="render-target" aria-hidden="true"></div>
            <div class="vignette"></div><div class="grain"></div><div class="embers" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
            <div class="scene-ui">
              <div class="scene-overline"><span>✦</span> ИНТЕРАКТИВНАЯ ИСТОРИЯ <span>✦</span></div>
              <h2>Приключения<br><em>Рутса</em></h2>
              <div class="scene-rule"><i></i><span>❧</span><i></i></div>
              <p>Одно утро. Одна таверна.<br />Слишком много неприятностей.</p>
              <button id="begin-story" class="begin-button"><span>ОТКРЫТЬ ИСТОРИЮ</span><b>→</b></button>
              <div class="scene-footer"><span>БАРТЕЙМЕР · РАССВЕТ</span><span>Ⅰ · Ⅲ</span></div>
            </div>
            <div class="camera-readout"><span>CAMERA</span><b id="camera-value">X 00 · Y 00</b></div>
          </div>
          <div class="renderer-bar">
            <div class="renderer-label">РЕНДЕРЕР</div>
            <div class="renderer-tabs" role="tablist" aria-label="Выбрать технологию рендера">
              <button class="renderer-tab active" data-renderer="pixi" role="tab" aria-selected="true">PIXI.JS</button>
              <button class="renderer-tab" data-renderer="phaser" role="tab" aria-selected="false">PHASER</button>
              <button class="renderer-tab" data-renderer="dom" role="tab" aria-selected="false">DOM / CSS</button>
            </div>
            <label class="motion-toggle"><input id="reduced-motion" type="checkbox" /><span class="switch"></span><span>Снизить движение</span></label>
          </div>
        </section>
        <aside class="notes-card">
          <div class="notes-top"><span>ПОЛЕВОЙ ЖУРНАЛ</span><span class="spark">✧</span></div>
          <div id="renderer-notes" class="renderer-notes"></div>
          <div class="separator"></div>
          <h3>Проверяем</h3>
          <ul class="check-list">
            <li><span>01</span> Параллакс и движение камеры</li>
            <li><span>02</span> Переход «обложка → история»</li>
            <li><span>03</span> DOM-кнопки поверх игрового canvas</li>
            <li><span>04</span> Reduced motion и клавиатура</li>
            <li><span>05</span> Отклик на мобильном размере</li>
          </ul>
          <button class="transition-demo" id="transition-demo"><span class="transition-icon">◈</span><span><b>ПРОИГРАТЬ ПЕРЕХОД</b><small>камера приближает книгу и открывает историю</small></span><i>↗</i></button>
          <p class="spike-note">Это экспериментальная лаборатория. Ни одна из технологий ещё не выбрана для основного приложения.</p>
        </aside>
      </div>
    </section>
    <section id="editor-view" class="view editor-view">
      <div class="intro-row editor-intro">
        <div><p class="eyebrow">ТЕХНИЧЕСКИЙ ПРОТОТИП · ЛОКАЛЬНЫЙ WORKSPACE</p><h1>Собрать <em>историю</em></h1></div>
        <p class="intro-copy">Проверка редактора без графовой библиотеки: сцены, связи и текст правятся в графе и панели свойств. Изменения сохраняются в YAML через ограниченный локальный Node API.</p>
      </div>
      <div class="editor-shell">
        <div class="editor-toolbar"><div><span class="file-icon">▤</span><span>roots-menu-spike / <b>content/story.yaml</b></span></div><div class="editor-actions"><span id="save-status" class="save-status">ЗАГРУЗКА…</span><button id="reload-story" class="small-button">ПЕРЕЗАГРУЗИТЬ</button><button id="save-story" class="small-button primary-small">СОХРАНИТЬ YAML</button></div></div>
        <div class="editor-workspace">
          <div class="graph-wrap"><div class="graph-heading"><span>ГРАФ СЦЕН</span><button id="add-scene" class="icon-button" aria-label="Добавить сцену">＋</button></div><div id="graph" class="graph-canvas"></div><div class="graph-legend"><span><i class="legend-start"></i> ВХОД</span><span><i class="legend-choice"></i> ВЫБОР</span><span><i class="legend-end"></i> УЗЕЛ</span><span class="zoom-note">ПЕРЕТАЩИ УЗЕЛ · ВЫБЕРИ ДЛЯ РЕДАКТИРОВАНИЯ</span></div></div>
          <aside class="inspector"><div class="inspector-head"><span>СВОЙСТВА СЦЕНЫ</span><span id="scene-id">—</span></div><div id="inspector-content" class="inspector-content"><p class="empty-inspector">Выбери сцену на графе, чтобы изменить её текст.</p></div></aside>
        </div>
        <div class="yaml-footer"><span><i></i> YAML · ЛОКАЛЬНАЯ ЗАПИСЬ</span><span id="yaml-count">0 СЦЕН</span><span id="yaml-error" role="status"></span></div>
      </div>
    </section>
  </main>
  <footer class="lab-footer"><span>DESIGN SPIKE / DECEMBER 2026</span><span>АРХИТЕКТУРНАЯ ЛАБОРАТОРИЯ</span><span>✦ &nbsp; ROOTS ADVENTURES</span></footer>
`;

const rendererDescriptions: Record<string, { label: string; text: string; pros: string[]; engine: string }> = {
  pixi: { label: 'PIXI.JS · WEBGL', engine: 'PIXIJS · WEBGL', text: '2D renderer: сцена — набор слоёв, управление камерой строится поверх сцены. Хорошо подходит для параллакса, частиц и кастомного игрового UI.', pros: ['Рендерер-компонент, не навязывает игровой цикл.', 'Тонкий контроль над слоями и эффектами.', 'DOM доступен как отдельный доступный UI-слой.'] },
  phaser: { label: 'PHASER · GAME ENGINE', engine: 'PHASER · GAME LOOP', text: 'Полноценный 2D runtime со сценами, камерой и tween-системой. Проверяем, не даст ли он лучший «игровой» результат ценой более тяжёлой архитектуры.', pros: ['Камера, таймлайны и игровые сцены уже встроены.', 'Подходит для интерактивных переходов и мини-игр.', 'Canvas UI требует отдельной доступной DOM-оболочки.'] },
  dom: { label: 'DOM / CSS · NATIVE', engine: 'DOM / CSS · NATIVE', text: 'Нативные DOM-слои с CSS transforms и Web Animations. Минимальный runtime, доступная типографика и быстрые итерации; сложные сцены потребуют дополнительной графической системы.', pros: ['Самые лёгкие сборка и UI.', 'Простая доступность/клавиатура.', 'Камера — трансформации CSS, без 2D scene graph.'] },
};

let activeRenderer = 'pixi';
let pixiApp: Application | undefined;
let phaserGame: PhaserGame | undefined;
let frame = 0;
let pointerX = 0;
let pointerY = 0;
let motionReduced = false;
let cameraZoomTarget = 1;
let pixiCamera: any;
let phaserCamera: any;
let domPicture: HTMLElement | undefined;
const stage = document.querySelector<HTMLElement>('#stage')!;
const target = document.querySelector<HTMLElement>('#render-target')!;
const cameraValue = document.querySelector<HTMLElement>('#camera-value')!;

function updateRendererNotes(key: string) {
  const info = rendererDescriptions[key];
  document.querySelector('#engine-label')!.textContent = info.engine;
  document.querySelector('#renderer-notes')!.innerHTML = `<p>${info.text}</p><ul>${info.pros.map((item) => `<li>${item}</li>`).join('')}</ul>`;
}

function setCameraReadout(x: number, y: number) {
  cameraValue.textContent = `X ${String(Math.round(x)).padStart(2, '0')} · Y ${String(Math.round(y)).padStart(2, '0')}`;
}

async function showDom() {
  target.innerHTML = '';
  target.className = 'render-target renderer-dom';
  const picture = document.createElement('div');
  picture.className = 'dom-picture';
  picture.style.backgroundImage = `url("${artUrl}")`;
  domPicture = picture;
  target.append(picture);
  const tick = () => {
    if (activeRenderer !== 'dom') return;
    const x = motionReduced ? 0 : pointerX * 20;
    const y = motionReduced ? 0 : pointerY * 12;
    picture.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${cameraZoomTarget})`;
    setCameraReadout(x, y);
    frame = requestAnimationFrame(tick);
  };
  cancelAnimationFrame(frame);
  tick();
}

async function showPixi() {
  const { Application, Assets, Sprite, Container, Graphics } = await import('pixi.js');
  target.innerHTML = '';
  target.className = 'render-target renderer-pixi';
  pixiApp?.destroy(true, { children: true, texture: false, textureSource: false });
  const app = new Application();
  await app.init({
    resizeTo: target,
    backgroundAlpha: 0,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    preference: 'webgl',
  });
  pixiApp = app;
  target.append(app.canvas);
  const texture = await Assets.load(artUrl);
  const camera = new Container();
  pixiCamera = camera;
  cameraZoomTarget = 1;
  camera.scale.set(1);
  app.stage.addChild(camera);
  const picture = new Sprite(texture);
  picture.anchor.set(0.5);
  picture.x = app.screen.width / 2;
  picture.y = app.screen.height / 2;
  const scale = Math.max(app.screen.width / texture.width, app.screen.height / texture.height) * 1.12;
  picture.scale.set(scale);
  camera.addChild(picture);
  const glow = new Graphics();
  glow.rect(0, 0, app.screen.width, app.screen.height).fill({ color: 0x211306, alpha: 0.06 });
  app.stage.addChild(glow);
  const particles = new Container();
  app.stage.addChild(particles);
  for (let i = 0; i < 20; i += 1) {
    const ember = new Graphics().circle(0, 0, 1 + (i % 3)).fill({ color: 0xf7bd61, alpha: 0.35 + (i % 3) * 0.1 });
    ember.x = Math.random() * app.screen.width;
    ember.y = Math.random() * app.screen.height;
    (ember as any).drift = 0.25 + Math.random() * 0.8;
    particles.addChild(ember);
  }
  app.ticker.add((ticker) => {
    if (activeRenderer !== 'pixi') return;
    const delta = Math.min(ticker.deltaTime, 2);
    const tx = motionReduced ? 0 : pointerX * 18;
    const ty = motionReduced ? 0 : pointerY * 12;
    camera.x += (tx - camera.x) * 0.045 * delta;
    camera.y += (ty - camera.y) * 0.045 * delta;
    camera.scale.x += (cameraZoomTarget - camera.scale.x) * 0.04 * delta;
    camera.scale.y += (cameraZoomTarget - camera.scale.y) * 0.04 * delta;
    particles.children.forEach((child) => {
      const ember = child as any;
      if (!motionReduced) ember.y -= (ember.drift ?? 0.5) * delta;
      if (ember.y < -8) ember.y = app.screen.height + 8;
    });
    setCameraReadout(camera.x, camera.y);
  });
  app.renderer.on('resize', (width, height) => {
    picture.x = width / 2;
    picture.y = height / 2;
    glow.clear().rect(0, 0, width, height).fill({ color: 0x211306, alpha: 0.06 });
  });
}

function createMenuScene(Phaser: any) {
  return class MenuScene extends Phaser.Scene {
    private background: any;
    constructor() { super('MenuScene'); }
    preload() { this.load.image('bartheimer', artUrl); }
    create() {
      const scene = this as any;
      this.background = scene.add.image(0, 0, 'bartheimer').setOrigin(0.5);
      phaserCamera = scene.cameras.main;
      phaserCamera.setZoom(1);
      this.fit();
      scene.scale.on('resize', () => this.fit());
    }
    fit() {
      if (!this.background) return;
      const scene = this as any;
      const scale = Math.max(scene.scale.width / this.background.width, scene.scale.height / this.background.height) * 1.12;
      this.background.setScale(scale).setPosition(scene.scale.width / 2, scene.scale.height / 2);
    }
    update() {
      if (!this.background || activeRenderer !== 'phaser') return;
      const camera = (this as any).cameras.main;
      const targetX = motionReduced ? 0 : pointerX * 24;
      const targetY = motionReduced ? 0 : pointerY * 14;
      camera.scrollX += (targetX - camera.scrollX) * 0.05;
      camera.scrollY += (targetY - camera.scrollY) * 0.05;
      setCameraReadout(camera.scrollX, camera.scrollY);
    }
  };
}

async function showPhaser() {
  const Phaser = (await import('phaser')).default;
  target.innerHTML = '';
  target.className = 'render-target renderer-phaser';
  phaserGame?.destroy(true);
  phaserGame = new Phaser.Game({
    type: Phaser.AUTO,
    parent: target,
    transparent: true,
    width: target.clientWidth,
    height: target.clientHeight,
    scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [createMenuScene(Phaser)],
    render: { antialias: true, pixelArt: false, roundPixels: false },
    input: { activePointers: 2 },
    banner: false,
  });
}

async function selectRenderer(key: string) {
  activeRenderer = key;
  document.querySelectorAll<HTMLButtonElement>('.renderer-tab').forEach((button) => {
    const selected = button.dataset.renderer === key;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-selected', String(selected));
  });
  updateRendererNotes(key);
  if (key === 'pixi') await showPixi();
  else if (key === 'phaser') await showPhaser();
  else await showDom();
}

document.querySelectorAll<HTMLButtonElement>('.renderer-tab').forEach((button) => {
  button.addEventListener('click', () => void selectRenderer(button.dataset.renderer!));
});
stage.addEventListener('pointermove', (event) => {
  const bounds = stage.getBoundingClientRect();
  pointerX = (event.clientX - bounds.left) / bounds.width - 0.5;
  pointerY = (event.clientY - bounds.top) / bounds.height - 0.5;
});
stage.addEventListener('pointerleave', () => { pointerX = 0; pointerY = 0; });
document.querySelector<HTMLInputElement>('#reduced-motion')!.addEventListener('change', (event) => {
  motionReduced = (event.target as HTMLInputElement).checked;
  document.documentElement.classList.toggle('reduce-motion', motionReduced);
});

let transitionActive = false;
function playTransition() {
  transitionActive = !transitionActive;
  cameraZoomTarget = motionReduced ? 1 : transitionActive ? 1.38 : 1;
  if (activeRenderer === 'phaser' && phaserCamera) {
    phaserCamera.zoomTo(cameraZoomTarget, motionReduced ? 0 : 1000, 'Sine.easeInOut');
  }
  if (activeRenderer === 'dom' && domPicture) {
    domPicture.style.transition = motionReduced ? 'none' : 'transform 1s cubic-bezier(.18,.75,.22,1)';
  }
  stage.classList.remove('story-opening');
  void stage.offsetWidth;
  stage.classList.add('story-opening');
  window.setTimeout(() => stage.classList.remove('story-opening'), motionReduced ? 0 : 1450);
  document.querySelector('#transition-demo b')!.textContent = transitionActive ? 'ВЕРНУТЬ КАМЕРУ' : 'ПРОИГРАТЬ ПЕРЕХОД';
}
document.querySelector('#transition-demo')!.addEventListener('click', playTransition);
document.querySelector('#begin-story')!.addEventListener('click', playTransition);

// ── Local authoring prototype ───────────────────────────────────────────────
type Choice = { id: string; label: string; next: string };
type Scene = { id: string; title: string; text: string; next?: string; choices?: Choice[]; ending?: boolean; layout?: { x: number; y: number } };
type Story = { id: string; locale: string; entry: string; scenes: Scene[] };
let story: Story | undefined;
let selectedSceneId = '';
let dragState: { id: string; offsetX: number; offsetY: number } | undefined;
const graph = document.querySelector<HTMLDivElement>('#graph')!;
const inspector = document.querySelector<HTMLDivElement>('#inspector-content')!;

async function loadStory() {
  const response = await fetch('/__local/story');
  if (!response.ok) throw new Error(`Не удалось прочитать YAML (${response.status})`);
  story = parse(await response.text()) as Story;
  selectedSceneId ||= story.entry;
  renderGraph();
  renderInspector();
  document.querySelector('#save-status')!.textContent = 'ФАЙЛ ЗАГРУЖЕН';
  document.querySelector('#yaml-count')!.textContent = `${story.scenes.length} СЦЕН`;
}

function scenePosition(scene: Scene, index: number) {
  if (!scene.layout) scene.layout = { x: 90 + index * 275, y: 120 };
  return scene.layout;
}

function renderGraph() {
  if (!story) return;
  const width = Math.max(graph.clientWidth, 930);
  const height = Math.max(graph.clientHeight, 460);
  graph.innerHTML = `<svg class="connections" width="${width}" height="${height}" aria-hidden="true"></svg><div class="scene-nodes"></div>`;
  const svg = graph.querySelector<SVGSVGElement>('.connections')!;
  const nodeLayer = graph.querySelector<HTMLDivElement>('.scene-nodes')!;
  story.scenes.forEach((scene, index) => {
    const pos = scenePosition(scene, index);
    const targets = scene.choices?.map((choice) => choice.next) ?? (scene.next ? [scene.next] : []);
    targets.forEach((targetId, pathIndex) => {
      const targetScene = story!.scenes.find((item) => item.id === targetId);
      if (!targetScene) return;
      const to = scenePosition(targetScene, story!.scenes.indexOf(targetScene));
      const offset = pathIndex * 10;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${pos.x + 190} ${pos.y + 58 + offset} C ${pos.x + 235} ${pos.y + 58 + offset}, ${to.x - 45} ${to.y + 58}, ${to.x} ${to.y + 58}`);
      path.setAttribute('class', scene.choices ? 'connection choice-connection' : 'connection');
      svg.append(path);
    });
    const card = document.createElement('button');
    card.className = `scene-node ${scene.id === story!.entry ? 'is-entry' : ''} ${scene.id === selectedSceneId ? 'is-selected' : ''}`;
    card.dataset.sceneId = scene.id;
    card.style.left = `${pos.x}px`;
    card.style.top = `${pos.y}px`;
    const badge = scene.id === story!.entry ? 'ВХОДНАЯ СЦЕНА' : scene.choices ? `${scene.choices.length} ВЫБОРА` : scene.ending ? 'ФИНАЛ' : 'СЦЕНА';
    card.innerHTML = `<span class="node-badge">${badge}</span><strong>${escapeHtml(scene.title)}</strong><small>${escapeHtml(scene.id)}</small><span class="node-port"></span>`;
    card.addEventListener('pointerdown', (event) => {
      const rect = card.getBoundingClientRect();
      dragState = { id: scene.id, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
      card.setPointerCapture(event.pointerId);
    });
    card.addEventListener('pointermove', (event) => {
      if (!dragState || dragState.id !== scene.id) return;
      const canvasRect = graph.getBoundingClientRect();
      pos.x = Math.max(15, event.clientX - canvasRect.left - dragState.offsetX + graph.scrollLeft);
      pos.y = Math.max(18, event.clientY - canvasRect.top - dragState.offsetY + graph.scrollTop);
      card.style.left = `${pos.x}px`;
      card.style.top = `${pos.y}px`;
      renderConnectionsOnly();
    });
    card.addEventListener('pointerup', () => { dragState = undefined; });
    card.addEventListener('click', () => { selectedSceneId = scene.id; renderGraph(); renderInspector(); });
    nodeLayer.append(card);
  });
  document.querySelector('#yaml-count')!.textContent = `${story.scenes.length} СЦЕН`;
}

function renderConnectionsOnly() {
  if (!story) return;
  const svg = graph.querySelector<SVGSVGElement>('.connections')!;
  svg.innerHTML = '';
  story.scenes.forEach((scene, index) => {
    const pos = scenePosition(scene, index);
    const targets = scene.choices?.map((choice) => choice.next) ?? (scene.next ? [scene.next] : []);
    targets.forEach((targetId, pathIndex) => {
      const targetScene = story!.scenes.find((item) => item.id === targetId);
      if (!targetScene) return;
      const to = scenePosition(targetScene, story!.scenes.indexOf(targetScene));
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${pos.x + 190} ${pos.y + 58 + pathIndex * 10} C ${pos.x + 235} ${pos.y + 58 + pathIndex * 10}, ${to.x - 45} ${to.y + 58}, ${to.x} ${to.y + 58}`);
      path.setAttribute('class', scene.choices ? 'connection choice-connection' : 'connection');
      svg.append(path);
    });
  });
}

function renderInspector() {
  if (!story) return;
  const scene = story.scenes.find((item) => item.id === selectedSceneId);
  if (!scene) return;
  document.querySelector('#scene-id')!.textContent = scene.id.toUpperCase();
  inspector.innerHTML = `<label>ИДЕНТИФИКАТОР<input id="scene-title" value="${escapeAttr(scene.title)}" /></label><label>ТЕКСТ СЦЕНЫ<textarea id="scene-text" rows="5">${escapeHtml(scene.text)}</textarea></label><div class="choice-header"><span>ВЫБОРЫ / ПЕРЕХОДЫ</span><button id="add-choice" class="icon-button" aria-label="Добавить выбор">＋</button></div><div id="choices"></div>`;
  inspector.querySelector<HTMLInputElement>('#scene-title')!.addEventListener('input', (event) => {
    scene.title = (event.target as HTMLInputElement).value;
    renderGraph();
  });
  inspector.querySelector<HTMLTextAreaElement>('#scene-text')!.addEventListener('input', (event) => { scene.text = (event.target as HTMLTextAreaElement).value; });
  const choices = inspector.querySelector<HTMLDivElement>('#choices')!;
  (scene.choices ?? []).forEach((choice, index) => {
    const row = document.createElement('div');
    row.className = 'choice-row';
    row.innerHTML = `<small>ВАРИАНТ ${index + 1}</small><input data-choice-label="${index}" value="${escapeAttr(choice.label)}" /><select data-choice-target="${index}">${story!.scenes.map((option) => `<option value="${escapeAttr(option.id)}" ${option.id === choice.next ? 'selected' : ''}>${escapeHtml(option.title)}</option>`).join('')}</select>`;
    choices.append(row);
    row.querySelector<HTMLInputElement>('input')!.addEventListener('input', (event) => { choice.label = (event.target as HTMLInputElement).value; });
    row.querySelector<HTMLSelectElement>('select')!.addEventListener('change', (event) => { choice.next = (event.target as HTMLSelectElement).value; renderGraph(); });
  });
  inspector.querySelector<HTMLButtonElement>('#add-choice')!.addEventListener('click', () => {
    const targetScene = story!.scenes.find((item) => item.id !== scene.id);
    if (!targetScene) return;
    scene.choices ??= [];
    scene.next = undefined;
    scene.choices.push({ id: `choice-${scene.choices.length + 1}`, label: 'Новый выбор', next: targetScene.id });
    renderGraph(); renderInspector();
  });
}

function escapeHtml(value: string) { return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;'); }
function escapeAttr(value: string) { return escapeHtml(value); }

document.querySelector('#save-story')!.addEventListener('click', async () => {
  if (!story) return;
  const status = document.querySelector('#save-status')!;
  const error = document.querySelector<HTMLElement>('#yaml-error')!;
  error.textContent = '';
  status.textContent = 'СОХРАНЯЕМ…';
  try {
    const yaml = stringify(story);
    const response = await fetch('/__local/story', { method: 'PUT', headers: { 'Content-Type': 'text/yaml' }, body: yaml });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? 'Ошибка записи');
    status.textContent = 'СОХРАНЕНО';
  } catch (caught) {
    status.textContent = 'ОШИБКА';
    error.textContent = caught instanceof Error ? caught.message : 'Не удалось записать YAML';
  }
});
document.querySelector('#reload-story')!.addEventListener('click', () => { void loadStory().catch(showLoadError); });
document.querySelector('#add-scene')!.addEventListener('click', () => {
  if (!story) return;
  const id = `scene-${story.scenes.length + 1}`;
  story.scenes.push({ id, title: 'Новая сцена', text: 'Добавьте текст сцены.', next: story.entry, layout: { x: 95 + story.scenes.length * 270, y: 300 } });
  selectedSceneId = id;
  renderGraph(); renderInspector();
});
function showLoadError(error: unknown) {
  document.querySelector('#save-status')!.textContent = 'НЕТ СОЕДИНЕНИЯ';
  document.querySelector('#yaml-error')!.textContent = error instanceof Error ? error.message : String(error);
}

void selectRenderer('pixi').catch((error) => {
  console.error(error);
  document.querySelector('#renderer-notes')!.innerHTML = `<p class="error-copy">Не удалось инициализировать Pixi: ${escapeHtml(String(error))}. Проверьте Phaser или DOM/CSS вариантом.</p>`;
});
void loadStory().catch(showLoadError);

document.querySelectorAll<HTMLButtonElement>('.nav-tab').forEach((button) => {
  button.addEventListener('click', () => {
    const editor = button.dataset.view === 'editor';
    document.querySelectorAll('.nav-tab').forEach((tab) => tab.classList.toggle('active', tab === button));
    document.querySelector('#menu-view')!.classList.toggle('active', !editor);
    document.querySelector('#editor-view')!.classList.toggle('active', editor);
    if (editor && story) renderGraph();
    if (!editor) void selectRenderer(activeRenderer);
  });
});
