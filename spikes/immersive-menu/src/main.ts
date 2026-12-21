import { parse } from 'yaml';
import catalogSource from './catalog.yaml?raw';
import './style.css';

type Checkpoint = { id: string; chapter: string; title: string; image: string; excerpt: string };
type Story = {
  id: string;
  title: string;
  chapter: string;
  opening: string;
  background: string;
  mark: string;
  prototype: boolean;
  music: { tempo: number; notes: number[]; bass: number[]; wave: OscillatorType };
  checkpoints: Checkpoint[];
};
const catalog = parse(catalogSource) as { stories: Story[] };
const stories = catalog.stories;
const renderer = import.meta.env.VITE_RENDERER || 'dom';
const root = document.querySelector<HTMLElement>('#tavern')!;
const world = document.querySelector<HTMLElement>('#world')!;
const lantern = document.querySelector<HTMLElement>('#lantern-light')!;
const bookmarkList = document.querySelector<HTMLElement>('#story-bookmarks')!;
const bookTransition = document.querySelector<HTMLElement>('#book-transition')!;
const closeBookButton = document.querySelector<HTMLButtonElement>('#close-book')!;
let reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.toggle('reduce-motion', reduceMotion);
let pointer = { x: 0, y: 0 };
const requestedGame = new URLSearchParams(window.location.search).get('game');
let selectedId = stories.some((story) => story.id === requestedGame) ? requestedGame! : stories[0].id;
let selectedCheckpointIndex = 0;
const statsKeyFor = (gameId: string) => `roots-adventures:history:v1:${gameId}`;
let zoomTarget = 1;
let engineSelect: ((id: string) => void) | undefined;
let phaserCamera: any;
let domLayers: HTMLElement[] = [];
let audioContext: AudioContext | undefined;
let musicMaster: GainNode | undefined;
let musicTimer: number | undefined;
let currentMusicId = selectedId;
let musicStep = 0;
let audioEnabled = false;
let audioStarting = false;

function imageFit(width: number, height: number, imageWidth: number, imageHeight: number) {
  const scale = Math.max(width / imageWidth, height / imageHeight) * 1.06;
  return { scale, x: width / 2, y: height / 2 + Math.max(0, scale * imageHeight - height) * 0.3 };
}
function storyById(id: string) { return stories.find((story) => story.id === id) ?? stories[0]; }
function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function renderBookmarks() {
  bookmarkList.innerHTML = stories.map((story, index) => `
    <button class="story-ribbon ${story.id === selectedId ? 'is-selected' : ''}" type="button" data-story="${escapeHtml(story.id)}" aria-label="${escapeHtml(story.title)} — ${escapeHtml(story.chapter)}" aria-pressed="${story.id === selectedId}">
      <span class="ribbon-art" style="background-image:url('${escapeHtml(story.background)}')"></span>
      <svg class="ribbon-shape" viewBox="0 0 220 360" preserveAspectRatio="none" aria-hidden="true">
        <path class="ribbon-fill" d="M10 9 Q10 3 18 3 H202 Q210 3 210 11 V298 L110 352 L10 298 Z" />
        <path class="ribbon-border" d="M17 13 H203 V293 L110 343 L17 293 Z" />
        <path class="ribbon-thread" d="M28 26 H192 V284 L110 326 L28 284 Z" />
        <path class="ribbon-ornament" d="M91 51 Q110 30 129 51 Q110 72 91 51 Z M110 35 V67 M100 51 H120" />
        <circle class="ribbon-hole" cx="110" cy="21" r="3" />
      </svg>
      <span class="ribbon-copy"><span class="ribbon-number">${String(index + 1).padStart(2, '0')}</span><strong>${escapeHtml(story.title)}</strong><span class="ribbon-chapter">${escapeHtml(story.chapter)}</span><span class="ribbon-mark" aria-hidden="true">${escapeHtml(story.mark)}</span></span>
      <span class="ribbon-shine" aria-hidden="true"></span>
    </button>`).join('');
  bookmarkList.querySelectorAll<HTMLButtonElement>('.story-ribbon').forEach((button) => {
    const id = button.dataset.story!;
    button.addEventListener('pointerenter', () => selectStory(id));
    button.addEventListener('focus', () => selectStory(id));
    button.addEventListener('pointerdown', () => { void unlockMusic(); });
    button.addEventListener('click', () => openBook(id));
    button.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openBook(id);
      }
    });
  });
}

function selectStory(id: string) {
  selectedId = id;
  root.dataset.story = id;
  bookmarkList.querySelectorAll<HTMLButtonElement>('.story-ribbon').forEach((button) => {
    const active = button.dataset.story === id;
    button.classList.toggle('is-selected', active);
    button.setAttribute('aria-pressed', String(active));
  });
  engineSelect?.(id);
  selectMusic(id);
}

async function mountPixi() {
  const { Application, Assets, Sprite, Container, Graphics } = await import('pixi.js');
  const app = new Application();
  await app.init({ resizeTo: world, backgroundColor: 0x160f0b, antialias: true, autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 1.5), preference: 'webgl' });
  world.append(app.canvas);
  const textures = await Promise.all(stories.map((story) => Assets.load(story.background)));
  const camera = new Container();
  camera.pivot.set(app.screen.width / 2, app.screen.height / 2);
  camera.position.set(app.screen.width / 2, app.screen.height / 2);
  app.stage.addChild(camera);
  const backgrounds = textures.map((texture, index) => {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    const fit = imageFit(app.screen.width, app.screen.height, texture.width, texture.height);
    sprite.position.set(fit.x, fit.y);
    sprite.scale.set(fit.scale);
    sprite.alpha = index === 0 ? 1 : 0;
    camera.addChild(sprite);
    return sprite;
  });
  let activeIndex = 0;
  let fadeTargets = backgrounds.map((_sprite, index) => index === 0 ? 1 : 0);
  engineSelect = (id) => {
    activeIndex = stories.findIndex((story) => story.id === id);
    fadeTargets = backgrounds.map((_sprite, index) => index === activeIndex ? 1 : 0);
  };
  engineSelect(selectedId);
  const motes = new Container();
  app.stage.addChild(motes);
  for (let index = 0; index < 22; index += 1) {
    const mote = new Graphics().circle(0, 0, index % 4 === 0 ? 1.8 : 1.1).fill({ color: 0xffd18b, alpha: 0.28 + (index % 3) * 0.08 });
    mote.x = Math.random() * app.screen.width;
    mote.y = Math.random() * app.screen.height;
    (mote as any).drift = 0.2 + Math.random() * 0.4;
    motes.addChild(mote);
  }
  app.ticker.add((ticker) => {
    const delta = Math.min(ticker.deltaTime, 2);
    const idle = reduceMotion ? 0 : Math.sin(performance.now() / 6200) * 3;
    const x = app.screen.width / 2 + (reduceMotion ? 0 : pointer.x * 11 + idle);
    const y = app.screen.height / 2 + (reduceMotion ? 0 : pointer.y * 8);
    camera.position.x += (x - camera.position.x) * 0.022 * delta;
    camera.position.y += (y - camera.position.y) * 0.022 * delta;
    const targetZoom = reduceMotion ? 1 : zoomTarget;
    camera.scale.x += (targetZoom - camera.scale.x) * 0.035 * delta;
    camera.scale.y += (targetZoom - camera.scale.y) * 0.035 * delta;
    backgrounds.forEach((sprite, index) => { sprite.alpha += (fadeTargets[index] - sprite.alpha) * 0.055 * delta; });
    for (const mote of motes.children as any[]) {
      if (!reduceMotion) mote.y -= mote.drift * delta;
      if (mote.y < -6) mote.y = app.screen.height + 6;
    }
  });
  app.renderer.on('resize', (width: number, height: number) => {
    camera.pivot.set(width / 2, height / 2);
    camera.position.set(width / 2, height / 2);
    backgrounds.forEach((sprite, index) => {
      const texture = textures[index];
      const fit = imageFit(width, height, texture.width, texture.height);
      sprite.position.set(fit.x, fit.y);
      sprite.scale.set(fit.scale);
    });
  });
}

function createPhaserScene(Phaser: any) {
  return class StorySelectionScene extends Phaser.Scene {
    private backgrounds: any[] = [];
    constructor() { super('StorySelectionScene'); }
    preload() { stories.forEach((story) => (this as any).load.image(story.id, story.background)); }
    create() {
      const scene = this as any;
      this.backgrounds = stories.map((story, index) => {
        const image = scene.add.image(0, 0, story.id).setOrigin(0.5).setAlpha(index === 0 ? 1 : 0);
        return image;
      });
      phaserCamera = scene.cameras.main;
      phaserCamera.setZoom(1);
      this.fit();
      scene.scale.on('resize', () => this.fit());
      engineSelect = (id) => {
        const selected = stories.findIndex((story) => story.id === id);
        this.backgrounds.forEach((image, index) => {
          scene.tweens.add({ targets: image, alpha: index === selected ? 1 : 0, duration: reduceMotion ? 0 : 650, ease: 'Sine.easeInOut' });
        });
      };
      engineSelect(selectedId);
    }
    fit() {
      const scene = this as any;
      this.backgrounds.forEach((image) => {
        const fit = imageFit(scene.scale.width, scene.scale.height, image.width, image.height);
        image.setPosition(fit.x, fit.y).setScale(fit.scale);
      });
    }
    update() {
      if (!phaserCamera) return;
      const idle = reduceMotion ? 0 : Math.sin(performance.now() / 6200) * 3;
      const x = reduceMotion ? 0 : pointer.x * 11 + idle;
      const y = reduceMotion ? 0 : pointer.y * 8;
      phaserCamera.scrollX += (x - phaserCamera.scrollX) * 0.022;
      phaserCamera.scrollY += (y - phaserCamera.scrollY) * 0.022;
      const desiredZoom = reduceMotion ? 1 : zoomTarget;
      phaserCamera.zoom += (desiredZoom - phaserCamera.zoom) * 0.04;
    }
  };
}

async function mountPhaser() {
  const Phaser = (await import('phaser')).default;
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: world,
    backgroundColor: '#160f0b',
    scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [createPhaserScene(Phaser)],
    render: { antialias: true, pixelArt: false, roundPixels: false },
    banner: false,
  });
}

function mountDom() {
  domLayers = stories.map((story, index) => {
    const layer = document.createElement('div');
    layer.className = `dom-tavern ${index === 0 ? 'is-visible' : ''}`;
    layer.style.backgroundImage = `url("${story.background}")`;
    world.append(layer);
    return layer;
  });
  engineSelect = (id) => {
    const selected = stories.findIndex((story) => story.id === id);
    domLayers.forEach((layer, index) => layer.classList.toggle('is-visible', index === selected));
  };
  engineSelect(selectedId);
  const tick = () => {
    const idle = reduceMotion ? 0 : Math.sin(performance.now() / 6200) * 2;
    const x = reduceMotion ? 0 : pointer.x * 12 + idle;
    const y = reduceMotion ? 0 : pointer.y * 8;
    domLayers.forEach((layer) => { layer.style.transform = `translate3d(${x}px,${y}px,0) scale(${zoomTarget})`; });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function selectMusic(id: string) {
  currentMusicId = id;
  musicStep = 0;
  if (!audioEnabled || !audioContext || !musicMaster) return;
  const story = storyById(id);
  const now = audioContext.currentTime;
  musicMaster.gain.cancelScheduledValues(now);
  musicMaster.gain.setTargetAtTime(0.065, now, 0.28);
  document.documentElement.style.setProperty('--music-hue', id === 'catacombs' ? '205' : id === 'pilgrim' ? '43' : '28');
  if (musicTimer) window.clearInterval(musicTimer);
  musicTimer = window.setInterval(() => playMusicNote(story), story.music.tempo);
  playMusicNote(story);
}

function playMusicNote(story: Story) {
  if (!audioContext || !musicMaster || audioContext.state !== 'running') return;
  const now = audioContext.currentTime;
  const note = story.music.notes[musicStep % story.music.notes.length];
  const bass = story.music.bass[Math.floor(musicStep / 2) % story.music.bass.length];
  const pluck = (frequency: number, duration: number, volume: number, wave: OscillatorType) => {
    const oscillator = audioContext!.createOscillator();
    const envelope = audioContext!.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, now);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(volume, now + 0.07);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(envelope).connect(musicMaster!);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.03);
  };
  pluck(note, 0.9, 0.12, story.music.wave);
  if (musicStep % 2 === 0) pluck(bass, 1.4, 0.075, 'sine');
  musicStep += 1;
}

async function unlockMusic() {
  if (audioEnabled || audioStarting) return;
  const AudioContextClass = window.AudioContext;
  if (!AudioContextClass) return;
  audioStarting = true;
  try {
    audioContext ??= new AudioContextClass();
    if (!musicMaster) {
      musicMaster = audioContext.createGain();
      musicMaster.gain.value = 0.0001;
      musicMaster.connect(audioContext.destination);
    }
    await audioContext.resume();
    if (audioContext.state !== 'running') return;
    audioEnabled = true;
    selectMusic(currentMusicId);
  } catch {
    // Browsers may defer audio until a direct user gesture; card pointerdown retries.
  } finally {
    audioStarting = false;
  }
}

function renderCheckpointTabs(story: Story) {
  const tabs = document.querySelector<HTMLElement>('#checkpoint-tabs')!;
  tabs.innerHTML = story.checkpoints.map((checkpoint, index) => `
    <button class="page-tab ${index === 0 ? 'is-current' : ''}" type="button" data-page="${index}" aria-label="${escapeHtml(checkpoint.chapter)} — ${escapeHtml(checkpoint.title)}" aria-pressed="${index === 0}">
      <svg viewBox="0 0 34 56" aria-hidden="true"><path d="M3 2h28v43L17 54 3 45z"/><path d="M7 6h20v35L17 49 7 41z"/></svg><span>${String(index + 1).padStart(2, '0')}</span>
    </button>`).join('');
  tabs.querySelectorAll<HTMLButtonElement>('.page-tab').forEach((button) => {
    button.addEventListener('click', () => selectCheckpoint(story, Number(button.dataset.page)));
  });
  document.querySelector('#checkpoint-count')!.textContent = String(story.checkpoints.length).padStart(2, '0');
}

type KeyChoiceRecord = { sceneId: string; sceneTitle: string; chapter: string; choiceId: string; choiceText: string };
function readStats(gameId = selectedId): { gameId: string; keyChoices: KeyChoiceRecord[] } {
  try {
    const parsed = JSON.parse(localStorage.getItem(statsKeyFor(gameId)) || 'null');
    if (parsed?.gameId === gameId && Array.isArray(parsed.keyChoices)) return parsed;
  } catch {
    // A damaged local ledger should not prevent opening the book or starting a story.
  }
  return { gameId, keyChoices: [] };
}

function refreshStats() {
  const stats = readStats(selectedId);
  const game = storyById(selectedId);
  document.querySelector('#stats-game-title')!.textContent = game.title;
  document.querySelector('#stats-count')!.textContent = `КЛЮЧЕВЫХ РЕШЕНИЙ · ${String(stats.keyChoices.length).padStart(2, '0')}`;
  const list = document.querySelector<HTMLOListElement>('#stats-key-choices')!;
  const empty = document.querySelector<HTMLElement>('#stats-empty')!;
  list.replaceChildren();
  empty.hidden = stats.keyChoices.length > 0;
  stats.keyChoices.forEach((record, index) => {
    const item = document.createElement('li');
    item.className = 'key-choice-entry';
    const number = document.createElement('span');
    number.className = 'key-choice-number';
    number.textContent = String(index + 1).padStart(2, '0');
    const content = document.createElement('div');
    content.className = 'key-choice-copy';
    const chapter = document.createElement('span');
    chapter.className = 'key-choice-chapter';
    chapter.textContent = record.chapter;
    const scene = document.createElement('strong');
    scene.className = 'key-choice-scene';
    scene.textContent = record.sceneTitle;
    const choice = document.createElement('p');
    choice.className = 'key-choice-text';
    choice.textContent = record.choiceText;
    content.append(chapter, scene, choice);
    item.append(number, content);
    list.append(item);
  });
}

function showStatistics() {
  refreshStats();
  const panel = document.querySelector<HTMLElement>('#statistics-panel')!;
  panel.hidden = false;
  panel.classList.remove('is-closing');
  void panel.offsetWidth;
  panel.classList.add('is-open');
  panel.focus();
}

function hideStatistics() {
  const panel = document.querySelector<HTMLElement>('#statistics-panel')!;
  if (panel.hidden) return;
  panel.classList.remove('is-open');
  panel.classList.add('is-closing');
  window.setTimeout(() => {
    panel.hidden = true;
    panel.classList.remove('is-closing');
  }, reduceMotion ? 0 : 720);
}

function selectCheckpoint(story: Story, index: number) {
  const checkpoint = story.checkpoints[index];
  if (!checkpoint) return;
  selectedCheckpointIndex = index;
  document.querySelectorAll<HTMLButtonElement>('.page-tab').forEach((button) => {
    const active = Number(button.dataset.page) === index;
    button.classList.toggle('is-current', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const page = document.querySelector<HTMLElement>('#checkpoint-page')!;
  page.classList.remove('page-turning');
  void page.offsetWidth;
  page.classList.add('page-turning');
  document.querySelector('#checkpoint-chapter')!.textContent = checkpoint.chapter;
  document.querySelector('#checkpoint-title')!.textContent = checkpoint.title;
  document.querySelector('#checkpoint-excerpt')!.textContent = checkpoint.excerpt;
  document.querySelector('#page-number')!.textContent = `${String(index + 1).padStart(2, '0')} / ${String(story.checkpoints.length).padStart(2, '0')}`;
  document.querySelector<HTMLElement>('#checkpoint-image')!.style.backgroundImage = `url("${checkpoint.image}")`;
  document.querySelector('#image-caption')!.textContent = checkpoint.chapter;
  const launch = document.querySelector<HTMLButtonElement>('#start-gameplay')!;
  launch.disabled = story.prototype;
  launch.querySelector('.start-label')!.textContent = story.prototype ? 'ДЕМО-ГЛАВА' : 'НАЧАТЬ ГЛАВУ';
}

function openBook(id: string) {
  selectStory(id);
  void unlockMusic();
  const selected = storyById(id);
  document.querySelector('#book-story-title')!.textContent = selected.title;
  document.querySelector('#book-story-opening')!.textContent = selected.opening;
  renderCheckpointTabs(selected);
  selectCheckpoint(selected, 0);
  zoomTarget = reduceMotion ? 1 : 1.22;
  if (renderer === 'phaser' && phaserCamera && !reduceMotion) phaserCamera.zoomTo(1.22, 1500, 'Sine.easeInOut');
  root.classList.add('is-opening');
  bookmarkList.inert = true;
  bookTransition.setAttribute('aria-hidden', 'false');
  bookTransition.inert = true;
  bookTransition.classList.remove('is-open', 'is-ready');
  void bookTransition.offsetWidth;
  bookTransition.classList.add('is-open');
  window.setTimeout(() => {
    if (!bookTransition.classList.contains('is-open')) return;
    bookTransition.classList.add('is-ready');
    bookTransition.inert = false;
    window.setTimeout(() => document.querySelector<HTMLButtonElement>('.page-tab')?.focus(), reduceMotion ? 0 : 450);
  }, reduceMotion ? 0 : 2050);
}

function closeBook() {
  root.classList.remove('is-opening');
  bookmarkList.inert = false;
  bookTransition.classList.remove('is-open', 'is-ready');
  bookTransition.setAttribute('aria-hidden', 'true');
  bookTransition.inert = true;
  zoomTarget = 1;
  const active = bookmarkList.querySelector<HTMLButtonElement>(`[data-story="${selectedId}"]`);
  window.setTimeout(() => active?.focus(), reduceMotion ? 0 : 550);
}

renderBookmarks();
root.addEventListener('pointerdown', () => { void unlockMusic(); });
if (renderer === 'pixi') void mountPixi();
else if (renderer === 'phaser') void mountPhaser();
else mountDom();
root.dataset.renderer = renderer;
root.dataset.story = selectedId;
closeBookButton.addEventListener('click', closeBook);
document.querySelector('#open-statistics')!.addEventListener('click', (event) => {
  event.preventDefault();
  showStatistics();
});
document.querySelector('#close-statistics')!.addEventListener('click', hideStatistics);
document.querySelector('#stats-return')!.addEventListener('click', hideStatistics);
document.querySelector('#start-gameplay')!.addEventListener('click', () => {
  const selectedStory = storyById(selectedId);
  const checkpoint = selectedStory.checkpoints[selectedCheckpointIndex];
  if (!checkpoint || selectedStory.prototype) return;
  const params = new URLSearchParams({ game: selectedStory.id, scene: checkpoint.id });
  try { sessionStorage.setItem('roots:gameplay-arrival', '1'); } catch { /* Transition remains decorative if storage is blocked. */ }
  bookTransition.classList.add('is-launching');
  window.setTimeout(() => {
    window.location.href = `/gameplay.html?${params.toString()}`;
  }, reduceMotion ? 30 : 750);
});
if (new URLSearchParams(window.location.search).get('view') === 'stats') showStatistics();
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') hideStatistics();
});
window.addEventListener('pointermove', (event) => {
  pointer = { x: event.clientX / window.innerWidth - 0.5, y: event.clientY / window.innerHeight - 0.5 };
  lantern.style.setProperty('--light-x', `${event.clientX}px`);
  lantern.style.setProperty('--light-y', `${event.clientY}px`);
});
window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (event) => {
  reduceMotion = event.matches;
  document.documentElement.classList.toggle('reduce-motion', reduceMotion);
});
window.addEventListener('pagehide', () => {
  if (musicTimer) window.clearInterval(musicTimer);
  void audioContext?.close();
});
