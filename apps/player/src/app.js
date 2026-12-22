import { checkpoints, GAME_ID, game, assetUrl, storyCatalog, gameRegistry, activateGame } from './game-content.ts';
import { LocalStorageProgressStore } from '@roots/browser-adapters';
import { PlayGame } from '@roots/runtime-application';

const copy = {
  ru: {
    title: 'ИСТОРИИ', tag: 'интерактивные истории', continue: 'Продолжить', bookIntro: 'Выберите контрольную главу, с которой хотите начать.', bookTitle: 'Книга истории', index: 'ЗАКЛАДКИ', launch: 'НАЧАТЬ ГЛАВУ', ledger: 'ЛЕТОПИСЬ', ledgerTitle: 'История решений', ledgerIntro: 'Здесь сохраняются только ключевые решения этой истории.', keyChoices: 'КЛЮЧЕВЫХ РЕШЕНИЙ', emptyLedger: 'Ключевые решения появятся здесь по ходу истории.', closeLedger: 'Вернуться к книге', startOverConfirm: 'Начать новую историю с этой главы? Текущий прогресс и история ключевых решений будут заменены.', menu: 'В МЕНЮ', page: 'СТРАНИЦА', goal: 'ЦЕЛЬ', continueSwipe: 'ЛИСТАЙТЕ СТРАНИЦУ, ЧТОБЫ ПРОДОЛЖИТЬ', pageHint: 'СВАЙПНИТЕ СТРАНИЦУ В СТОРОНУ ВЫБОРА', left: 'ВЛЕВО / ВВЕРХ', right: 'ВПРАВО / ВНИЗ', keyboard: 'СТРЕЛКИ НА КЛАВИАТУРЕ — ТОЖЕ ВЫБОР', finish: 'ИСТОРИЯ', ending: 'АЛЬТЕРНАТИВНЫЙ ФИНАЛ', openEnding: 'ОТКРЫТЫЙ ФИНАЛ', contentEnd: 'КОНЕЦ ДОСТУПНОЙ ЧАСТИ', endingSwipe: 'СВАЙПНИТЕ, ЧТОБЫ ЗАКРЫТЬ ЗАПИСЬ', checkpoint: 'К контрольной точке', beginAgain: 'Начать сначала', home: 'В главное меню', audioOn: 'Выключить музыку', audioOff: 'Включить музыку', language: 'Switch to English', saveError: 'Не удалось сохранить прогресс. Продолжайте игру; проверьте доступность хранилища браузера.', rights: 'ИНТЕРАКТИВНАЯ ИСТОРИЯ', switchHint: 'ЯЗЫК И ЗВУК', soundError: 'Не удалось включить музыку в этом браузере.', choiceUnavailable: 'Этот вариант сейчас недоступен.', incompatibleSave: 'Сохранение этой игры несовместимо. Можно начать новую историю с выбранной главы.', glitchOn: 'Включить глитч', glitchOff: 'Выключить глитч', age: 'ВОЗРАСТ', genre: 'ЖАНР', renderFailed: 'Сцену не удалось открыть. Вернитесь в меню и продолжите с контрольной точки.',
  },
  en: {
    title: 'STORIES', tag: 'interactive stories', continue: 'Continue', bookIntro: 'Choose a checkpoint to begin from.', bookTitle: 'The Storybook', index: 'BOOKMARKS', launch: 'BEGIN CHAPTER', ledger: 'CHRONICLE', ledgerTitle: 'Choice history', ledgerIntro: 'Only pivotal decisions in this story are recorded here.', keyChoices: 'KEY DECISIONS', emptyLedger: 'Key decisions will appear here as you play.', closeLedger: 'Return to the book', startOverConfirm: 'Begin a new story from this chapter? Current progress and key decision history will be replaced.', menu: 'TO MENU', page: 'PAGE', goal: 'GOAL', continueSwipe: 'SWIPE THE PAGE TO CONTINUE', pageHint: 'SWIPE THE PAGE TOWARDS A CHOICE', left: 'LEFT / UP', right: 'RIGHT / DOWN', keyboard: 'ARROW KEYS ALSO MAKE THE CHOICE', finish: 'THE STORY', ending: 'ALTERNATIVE ENDING', openEnding: 'OPEN ENDING', contentEnd: 'END OF AVAILABLE CONTENT', endingSwipe: 'SWIPE TO CLOSE THE RECORD', checkpoint: 'Return to checkpoint', beginAgain: 'Start from the beginning', home: 'Main menu', audioOn: 'Turn music off', audioOff: 'Turn music on', language: 'Переключить на русский', saveError: 'Progress could not be saved. You can keep playing; check browser storage availability.', rights: 'INTERACTIVE STORY', switchHint: 'LANGUAGE AND SOUND', soundError: 'Music could not be enabled in this browser.', choiceUnavailable: 'This option is not available right now.', incompatibleSave: 'This save is incompatible. You can start a new story from the selected chapter.', glitchOn: 'Turn glitch on', glitchOff: 'Turn glitch off', age: 'AGE', genre: 'GENRE', renderFailed: 'This scene could not be opened. Return to the menu and continue from a checkpoint.',
  },
};

const app = document.querySelector('#app');
const status = document.querySelector('#screen-reader-status');
const audioWarning = document.querySelector('#audio-warning');
const languageButton = document.querySelector('#language-toggle');
const soundButton = document.querySelector('#sound-toggle');
const brandTitle = document.querySelector('#brand-title');
const brandTag = document.querySelector('#brand-tag');
const storage = (() => { try { return window.localStorage; } catch { return null; } })();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const glitchToggle = document.querySelector('#glitch-toggle');
const imageCache = new Map();

let language = 'ru';
let view = 'home';
let selectedCheckpoint = checkpoints[0];
/** Last stated goal, carried from card to card until a scene changes it. */
let activeObjective = '';
let selectedGameId = storyCatalog[0]?.gameId || GAME_ID;
let currentScene = null;
let gameSession = null;
let pageHistory = [];
let frontPage = null;
let underPage = null;
let isTurning = false;
let pointerSession = null;
let atmosphereFrame = 0;
let atmosphereLastPaint = 0;
let sceneImage = null;
let incomingSceneImage = null;
let sceneImageMix = 1;
let canvasSize = { width: 0, height: 0, ratio: 1 };
let pointerPosition = { x: 0, y: 0 };
let audioContext = null;
let audioGain = null;
let audioTimer = 0;
let audioStep = 0;
let currentMusicTheme = 'ambient';
let playMusicBeat = null;
let soundEnabled = false;
let launchLocked = false;
let launchTimer = 0;
let ledgerCloseTimer = 0;

try { language = storage?.getItem('roots-language') === 'en' ? 'en' : 'ru'; } catch { language = 'ru'; }
const L = () => copy[language] || copy.en;
const local = (value) => typeof value === 'string' ? value : value?.[language] ?? value?.[game.manifest.fallbackLocale] ?? '';
const memoryProgress = new Map();
const memoryProgressStore = {
  read: (id) => memoryProgress.get(id) || null,
  readStatus: (id) => memoryProgress.has(id) ? 'valid' : 'none',
  write: (progress) => { memoryProgress.set(progress.gameId, progress); return true; },
  readChoices: (id) => memoryProgress.get(id)?.history || [],
  writeChoices: (id, choices) => { const progress = memoryProgress.get(id); if (!progress) return false; memoryProgress.set(id, { ...progress, history: choices }); return true; },
  clearChoices: (id) => { const progress = memoryProgress.get(id); if (progress) memoryProgress.set(id, { ...progress, history: [] }); return true; },
};
const progressStore = storage ? new LocalStorageProgressStore(storage, Object.fromEntries(gameRegistry.allGames().map((registered) => [registered.manifest.id, {
  specVersion: registered.manifest.specVersion,
  contentVersion: registered.manifest.contentVersion,
  initialState: registered.manifest.initialState,
  scenes: registered.scenes,
  checkpoints: registered.manifest.checkpoints,
}]))) : memoryProgressStore;
const playGame = new PlayGame(gameRegistry, progressStore);
const progressNow = (gameId = GAME_ID) => progressStore.read(gameId);
const sceneFor = (id) => playGame.getSceneView(game, id, language, view === 'game' && gameSession?.gameId === GAME_ID ? gameSession.state : undefined);
const sceneIds = () => playGame.getSceneIds(game);
const artFor = (node) => assetUrl(node?.imageAsset || game.manifest.cover);

let glitchEnabled = false;
try { glitchEnabled = storage?.getItem('roots-glitch') !== 'off'; } catch { glitchEnabled = true; }

/** Applies the story skin (`book` by default) and the glitch permission to the document. */
function applyPresentation() {
  const sharedShell = view === 'home';
  const skin = sharedShell ? 'book' : (game.manifest.skin || 'book');
  const supportsGlitch = !sharedShell && Boolean(game.manifest.glitch);
  const glitchAllowed = supportsGlitch && glitchEnabled && !reducedMotion.matches;
  document.body.dataset.skin = skin;
  document.body.dataset.glitch = glitchAllowed ? 'on' : 'off';
  if (glitchToggle) {
    glitchToggle.hidden = !supportsGlitch;
    glitchToggle.setAttribute('aria-pressed', String(glitchAllowed));
    const state = glitchToggle.querySelector('small');
    if (state) state.textContent = glitchEnabled ? 'ON' : 'OFF';
    glitchToggle.setAttribute('aria-label', glitchEnabled ? L().glitchOff : L().glitchOn);
    glitchToggle.title = glitchEnabled ? L().glitchOff : L().glitchOn;
  }
  ensureArchiveSkinLoaded(skin);
}
/* If archive.css is missing or stale (a second request, a cached copy, a broken
   import), the screen would fall back to the paper look while the manifest still
   says "archive". This built-in subset keeps the surfaces honest; archive.css
   stays the source of truth and wins whenever it loads (it sets --skin-archive). */
const archiveFallbackCss = `
body[data-skin="archive"]{background:#05080d}
body[data-skin="archive"] .chapter-book-screen,body[data-skin="archive"] .gameplay{background:radial-gradient(ellipse at 50% 30%,#0c2233,#050b12 55%,#03060a)!important}
body[data-skin="archive"] .book-dim{background:radial-gradient(ellipse at 50% 12%,#0c2233,#050b12 46%,#03060a)!important}
body[data-skin="archive"] .chapter-book{background:#071019!important;border:1px solid #1d4a63!important;border-radius:2px!important;box-shadow:0 0 44px #0d3d5a4d!important;transform:none!important}
body[data-skin="archive"] .book-leaf,body[data-skin="archive"] .story-paper{background:linear-gradient(180deg,#08131d,#050a10 60%,#04070b)!important;border:1px solid #1d4a63!important;border-radius:0!important;box-shadow:inset 0 0 44px #04141d!important;color:#c7dbe6!important;font-family:ui-monospace,'SFMono-Regular',Menlo,monospace!important}
body[data-skin="archive"] .book-cover-underlay,body[data-skin="archive"] .book-spine,body[data-skin="archive"] .book-cover-shadow,body[data-skin="archive"] .chapter-turn,body[data-skin="archive"] .leaf-corner,body[data-skin="archive"] .leaf-rule,body[data-skin="archive"] .page-corner{display:none!important}
body[data-skin="archive"] .leaf-kicker,body[data-skin="archive"] .story-chapter{color:#5aa9ff!important;text-align:left!important}
body[data-skin="archive"] #book-heading,body[data-skin="archive"] #checkpoint-title,body[data-skin="archive"] .story-title,body[data-skin="archive"] #ending-title,body[data-skin="archive"] .ledger-page h2{color:#e8f7ff!important;font-family:ui-monospace,'SFMono-Regular',Menlo,monospace!important;text-align:left!important;text-transform:uppercase!important}
body[data-skin="archive"] .book-intro,body[data-skin="archive"] .checkpoint-excerpt,body[data-skin="archive"] .story-text,body[data-skin="archive"] #ending-copy{color:#b9cfdd!important;font-family:ui-monospace,'SFMono-Regular',Menlo,monospace!important;text-align:left!important}
body[data-skin="archive"] .checkpoint-tabs{display:flex!important;flex-direction:column!important;gap:6px!important;max-height:42%!important}
body[data-skin="archive"] .page-tab{display:grid!important;grid-template-columns:28px minmax(0,1fr) 12px!important;align-items:center!important;padding:8px 10px!important;border:1px solid #16384b!important;background:#071119!important;text-align:left!important}
body[data-skin="archive"] .page-tab::before,body[data-skin="archive"] .page-tab::after{display:none!important}
body[data-skin="archive"] .page-tab[aria-pressed="true"]{border-color:#8bffcf!important;background:#07181a!important}
body[data-skin="archive"] .page-tab .tab-label{display:block!important;color:#a9c2d0!important;font:500 10px/1.3 ui-monospace,'SFMono-Regular',Menlo,monospace!important;text-transform:uppercase!important}
body[data-skin="archive"] .checkpoint-art,body[data-skin="archive"] .page-illustration{border:1px solid #1d4a63!important;box-shadow:inset 0 0 40px #02080d!important}
body[data-skin="archive"] .ending-leaf{background:linear-gradient(180deg,#08131d,#050a10 62%,#04070b)!important;border:1px solid #1d4a63!important;border-radius:2px!important;color:#b9cfdd!important;font-family:ui-monospace,'SFMono-Regular',Menlo,monospace!important}
body[data-skin="archive"] .ending-wash{background:linear-gradient(180deg,#03070b70,#03070be6 62%,#03070b)!important}
body[data-skin="archive"] .ledger-page{background:linear-gradient(180deg,#08131d,#050a10 70%,#04070b)!important;border:1px solid #143243!important;color:#b9cfdd!important;font-family:ui-monospace,'SFMono-Regular',Menlo,monospace!important}
`;
let archiveFallbackApplied = false;
function ensureArchiveSkinLoaded(skin) {
  if (skin !== 'archive' || archiveFallbackApplied) return;
  const sentinel = window.getComputedStyle(document.body).getPropertyValue('--skin-archive').trim();
  if (sentinel === '1') return;
  const style = document.createElement('style');
  style.id = 'archive-critical';
  style.textContent = archiveFallbackCss;
  document.head.append(style);
  archiveFallbackApplied = true;
}

const ledgerLabel = () => local(game.manifest.ledgerLabel) || L().ledger;

const musicThemes = {
  ambient: { notes: [220, 261.63, 329.63, 293.66, 261.63, 196, 220, 329.63], bass: [110, 146.83, 164.81, 130.81] },
  'tavern-lute': { notes: [196, 293.66, 392, 329.63, 293.66, 220, 261.63, 392], bass: [98, 146.83, 196, 130.81] },
  'puzzle-night': { notes: [220, 261.63, 311.13, 293.66, 233.08, 196, 246.94, 311.13], bass: [110, 130.81, 155.56, 116.54] },
  'echo-requiem': { notes: [261.63, 311.13, 349.23, 311.13, 233.08, 261.63, 196, 233.08], bass: [65.41, 77.78, 87.31, 58.27] },
  karma: { notes: [146.83, 155.56, 174.61, 146.83, 116.54, 138.59, 146.83, 110], bass: [36.71, 38.89, 43.65, 29.14] },
  phantom: { notes: [196, 207.65, 196, 174.61, 155.56, 174.61, 196, 146.83], bass: [49, 51.91, 43.65, 36.71] },
  'white-room': { notes: [392, 440, 523.25, 440, 392, 349.23, 392, 523.25], bass: [98, 110, 130.81, 87.31] },
  zola: { notes: [155.56, 174.61, 207.65, 174.61, 138.59, 155.56, 116.54, 138.59], bass: [38.89, 43.65, 51.91, 34.65] },
  'mercy-3': { notes: [174.61, 196, 233.08, 207.65, 174.61, 155.56, 174.61, 196], bass: [43.65, 49, 58.27, 38.89] },
  cipher: { notes: [116.54, 123.47, 146.83, 123.47, 103.83, 116.54, 92.5, 103.83], bass: [29.14, 30.87, 36.71, 25.96] },
  prism: { notes: [220, 246.94, 293.66, 261.63, 220, 196, 220, 246.94], bass: [55, 61.74, 73.42, 49] },
  asclepius: { notes: [174.61, 185, 174.61, 155.56, 138.59, 155.56, 174.61, 130.81], bass: [43.65, 46.25, 38.89, 32.7] },
  sterilization: { notes: [311.13, 293.66, 311.13, 349.23, 311.13, 277.18, 311.13, 261.63], bass: [77.78, 73.42, 87.31, 65.41] },
};
function musicSequence(themeId) {
  const key = String(themeId || 'ambient');
  const hasTheme = Object.hasOwn(musicThemes, key);
  const selectedTheme = hasTheme ? musicThemes[key] : musicThemes.ambient;
  let hash = 0;
  for (const character of key) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  const ratio = hasTheme ? 1 : 2 ** ((Math.abs(hash % 9) - 4) / 12);
  return { notes: selectedTheme.notes.map((note) => note * ratio), bass: selectedTheme.bass.map((note) => note * ratio) };
}
function switchMusicTheme(themeId) {
  currentMusicTheme = themeId || 'ambient';
  audioStep = 0;
  if (soundEnabled && playMusicBeat) playMusicBeat();
}

function setHeader() {
  document.documentElement.lang = language;
  brandTitle.textContent = L().title;
  brandTag.textContent = L().tag;
  document.title = L().title;
  document.querySelector('.global-header').setAttribute('aria-label', L().switchHint);
  document.querySelector('#brand-home').setAttribute('aria-label', L().home);
  languageButton.innerHTML = `${language.toUpperCase()} <span aria-hidden="true">⌄</span>`;
  languageButton.setAttribute('aria-label', L().language);
  soundButton.querySelector('small').textContent = soundEnabled ? 'ON' : 'OFF';
  soundButton.setAttribute('aria-label', soundEnabled ? L().audioOn : L().audioOff);
  soundButton.setAttribute('aria-pressed', String(soundEnabled));
  soundButton.title = soundEnabled ? L().audioOn : L().audioOff;
  applyPresentation();
}

function setView(next) {
  view = next;
  document.body.dataset.view = next;
  app.dataset.view = next;
}

function saveCurrentScene(id, checkpoint = null) {
  if (!gameSession) return false;
  const previous = progressNow();
  const nextCheckpoint = checkpoint || (checkpoints.includes(id) ? id : previous?.checkpoint || gameSession.checkpoint || checkpoints[0]);
  const visited = gameSession.state.visited.includes(id) ? gameSession.state.visited : [...gameSession.state.visited, id];
  gameSession = { ...gameSession, sceneId: id, checkpoint: nextCheckpoint, state: { ...gameSession.state, visited } };
  const saved = playGame.saveSession(game, gameSession);
  if (!saved && storage) announce(L().saveError);
  return saved;
}

function announce(message) {
  status.textContent = '';
  requestAnimationFrame(() => { status.textContent = message; });
}

function clearAtmosphere() {
  if (atmosphereFrame) cancelAnimationFrame(atmosphereFrame);
  atmosphereFrame = 0;
  atmosphereLastPaint = 0;
  sceneImage = null;
  incomingSceneImage = null;
  sceneImageMix = 1;
}

function renderHome() {
  clearAtmosphere();
  if (launchTimer) window.clearTimeout(launchTimer);
  launchTimer = 0;
  launchLocked = false;
  isTurning = false;
  pointerSession = null;
  pageHistory = [];
  setView('home');
  applyPresentation();
  const availableStories = storyCatalog.filter((entry) => entry.status === 'available');
  const ambientBackground = new URL('../assets/menu-scene.jpg', import.meta.url).href;
  app.innerHTML = `
    <section class="home-view story-catalog" aria-label="${language === 'ru' ? 'Выбор истории' : 'Choose a story'}">
      <div class="story-world" id="story-world" aria-hidden="true">
        <div class="story-world-layer is-visible" data-world="ambient"></div>
      </div>
      <div class="catalog-grade" aria-hidden="true"></div>
      <div class="catalog-candlelight" aria-hidden="true"></div>
      <div class="catalog-dust" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <nav id="story-bookmarks" class="bookmark-list" aria-label="${language === 'ru' ? 'Выбрать историю' : 'Choose a story'}"></nav>
    </section>`;

  const world = document.querySelector('#story-world');
  world.querySelector('[data-world="ambient"]').style.backgroundImage = `url("${ambientBackground}")`;
  for (const entry of availableStories) {
    const layer = document.createElement('div');
    layer.className = 'story-world-layer';
    layer.dataset.world = entry.gameId;
    layer.style.backgroundImage = `url("${assetUrl(entry.cover, entry.gameId)}")`;
    world.append(layer);
  }

  const bookmarkList = document.querySelector('#story-bookmarks');
  const restoreAmbient = () => {
    switchMusicTheme('ambient');
    world.querySelectorAll('.story-world-layer').forEach((layer) => layer.classList.toggle('is-visible', layer.dataset.world === 'ambient'));
    bookmarkList.querySelectorAll('.story-ribbon').forEach((button) => {
      button.classList.remove('is-selected');
      button.setAttribute('aria-pressed', 'false');
    });
  };
  const highlightStory = (entry) => {
    switchMusicTheme(entry.musicTheme || entry.gameId);
    world.querySelectorAll('.story-world-layer').forEach((layer) => layer.classList.toggle('is-visible', layer.dataset.world === entry.gameId));
    bookmarkList.querySelectorAll('.story-ribbon').forEach((button) => {
      const selected = button.dataset.gameId === entry.gameId;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  };

  availableStories.forEach((entry, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'story-ribbon';
    button.dataset.gameId = entry.gameId;
    button.dataset.skin = entry.skin || 'book';
    button.setAttribute('aria-label', `${local(entry.title)} — ${local(entry.subtitle)}. ${local(entry.summary)}`);
    button.setAttribute('aria-pressed', 'false');

    const coverArt = document.createElement('span');
    coverArt.className = 'ribbon-art';
    coverArt.setAttribute('aria-hidden', 'true');
    coverArt.style.backgroundImage = `url("${assetUrl(entry.cover, entry.gameId)}")`;

    const ornament = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ornament.setAttribute('class', 'ribbon-shape');
    ornament.setAttribute('viewBox', '0 0 220 360');
    ornament.setAttribute('preserveAspectRatio', 'none');
    ornament.setAttribute('aria-hidden', 'true');
    ornament.innerHTML = '<path class="ribbon-fill" d="M10 9 Q10 3 18 3 H202 Q210 3 210 11 V298 L110 352 L10 298 Z"/><path class="ribbon-border" d="M17 13 H203 V293 L110 343 L17 293 Z"/><path class="ribbon-thread" d="M28 26 H192 V284 L110 326 L28 284 Z"/><path class="ribbon-ornament" d="M91 51 Q110 30 129 51 Q110 72 91 51 Z M110 35 V67 M100 51 H120"/><circle class="ribbon-hole" cx="110" cy="21" r="3"/>';

    const copyBlock = document.createElement('span');
    copyBlock.className = 'ribbon-copy';
    const number = document.createElement('span');
    number.className = 'ribbon-number';
    number.textContent = String(index + 1).padStart(2, '0');
    const title = document.createElement('strong');
    title.textContent = local(entry.title);
    const subtitle = document.createElement('span');
    subtitle.className = 'ribbon-chapter';
    subtitle.textContent = local(entry.subtitle);
    const description = document.createElement('span');
    description.className = 'ribbon-description';
    description.textContent = local(entry.summary);
    copyBlock.append(number, title, subtitle, description);
    if (entry.genre || entry.ageRating) {
      const badges = document.createElement('span');
      badges.className = 'ribbon-badges';
      if (entry.genre) {
        const genre = document.createElement('span');
        genre.className = 'ribbon-genre';
        genre.textContent = local(entry.genre);
        badges.append(genre);
      }
      if (entry.ageRating) {
        const age = document.createElement('span');
        age.className = 'ribbon-age';
        age.textContent = entry.ageRating;
        age.setAttribute('aria-label', `${L().age} ${entry.ageRating}`);
        badges.append(age);
      }
      copyBlock.append(badges);
    }
    button.append(coverArt, ornament, copyBlock);
    button.addEventListener('pointerenter', () => highlightStory(entry));
    button.addEventListener('pointerleave', () => {
      if (document.activeElement !== button) restoreAmbient();
    });
    button.addEventListener('focus', () => highlightStory(entry));
    button.addEventListener('blur', () => {
      if (!button.matches(':hover')) restoreAmbient();
    });
    button.addEventListener('click', () => {
      highlightStory(entry);
      selectedGameId = entry.gameId;
      activateGame(entry.gameId);
      selectedCheckpoint = entry.entryPoint;
      openChapterBook(entry.entryPoint, true);
    });
    bookmarkList.append(button);
  });
}
function createBookMarkup() {
  applyPresentation();
  const savedProgress = progressNow();
  const saveStatus = playGame.getSaveStatus(GAME_ID);
  const selectedGame = storyCatalog.find((entry) => entry.gameId === selectedGameId) || game.manifest;
  app.innerHTML = `
    <section class="chapter-book-screen is-arriving" aria-labelledby="book-heading">
      <div class="book-dim" aria-hidden="true"></div>
      <a class="book-back" href="#home" id="book-back"><span aria-hidden="true">←</span> ${L().menu}</a>
      <div class="book-camera">
        <div class="chapter-book">
          <div class="book-cover-underlay" aria-hidden="true"></div>
          <article class="book-leaf index-leaf">
            <span class="leaf-corner leaf-corner-a" aria-hidden="true">❧</span>
            <p class="leaf-kicker">${L().finish}</p>${game.manifest.ageRating ? `<span class="archive-age">${game.manifest.ageRating}</span>` : ''}
            <h1 id="book-heading"></h1>
            <p id="book-intro-copy" class="book-intro"></p>
            <div class="chapter-count"><span>${L().index}</span><i></i><b id="checkpoint-count"></b></div>
            <nav id="checkpoint-tabs" class="checkpoint-tabs" aria-label="${L().index}"></nav>
            <div class="book-leaf-footer"><span>${L().rights}</span>${saveStatus === 'incompatible' ? `<span class="save-warning" role="status">${L().incompatibleSave}</span>` : ''}${savedProgress ? `<button id="resume-story" class="leaf-bookmark resume-bookmark" type="button"><span aria-hidden="true">↻</span> ${L().continue}</button>` : ''}<button id="open-ledger" class="leaf-bookmark" type="button"><span aria-hidden="true">✦</span> ${ledgerLabel()} <span aria-hidden="true">→</span></button></div>
          </article>
          <article id="checkpoint-page" class="book-leaf checkpoint-leaf">
            <span class="leaf-corner leaf-corner-b" aria-hidden="true">✧</span>
            <div id="checkpoint-art" class="checkpoint-art"><span id="checkpoint-caption"></span></div>
            <p id="checkpoint-chapter" class="leaf-kicker"></p>
            <h2 id="checkpoint-title"></h2>
            <div class="leaf-rule" aria-hidden="true"><i></i><span>❧</span><i></i></div>
            <p id="checkpoint-excerpt" class="checkpoint-excerpt"></p>
            <span id="checkpoint-folio" class="checkpoint-folio"></span>
            <button id="launch-chapter" class="leaf-bookmark launch-chapter" type="button"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M17 2.5C11.2 3.4 6.2 7.7 4.5 14.8c2.6-.9 4.6-2.6 6.2-5C12.4 7.3 14.3 4.6 17 2.5Z"/><path d="M3 17 11.2 8.8M3 17l3.8-.9L4 13.4"/></svg><span>${L().launch}</span></button>
          </article>
          <div class="chapter-turn" aria-hidden="true"><div class="chapter-turn-front"><span>✧</span><i></i><i></i><i></i></div><div class="chapter-turn-back"><span>❧</span><i></i><i></i><i></i></div></div>
          <div class="book-spine" aria-hidden="true"></div>
        </div>
      </div>
      <section id="ledger-overlay" class="ledger-overlay" role="dialog" aria-modal="true" aria-labelledby="ledger-heading" aria-describedby="ledger-description" tabindex="-1" hidden></section>
    </section>`;
  document.querySelector('#book-heading').textContent = local(selectedGame?.title) || L().bookTitle;
  document.querySelector('#book-intro-copy').textContent = local(selectedGame?.summary) || L().bookIntro;
  renderCheckpointTabs();
  selectCheckpoint(selectedCheckpoint, false);

  const book = document.querySelector('.chapter-book-screen');
  document.querySelector('#book-back').addEventListener('click', (event) => { event.preventDefault(); renderHome(); });
  document.querySelector('#open-ledger').addEventListener('click', openLedger);
  document.querySelector('#resume-story')?.addEventListener('click', () => {
    const saved = progressNow();
    if (saved && playGame) enterGame(playGame.continue(game), { fromMenu: true });
  });
  document.querySelector('#launch-chapter').addEventListener('click', launchSelectedChapter);
  window.setTimeout(() => {
    if (!book.isConnected) return;
    book.classList.add('is-ready');
    book.classList.remove('is-arriving');
    document.querySelector('.page-tab.is-current')?.focus({ preventScroll: true });
  }, reducedMotion.matches ? 0 : 1800);
}

function openChapterBook(id = checkpoints[0], animate = true) {
  selectedCheckpoint = checkpoints.includes(id) ? id : checkpoints[0];
  setView('book');
  createBookMarkup();
  if (!animate || reducedMotion.matches) {
    const book = document.querySelector('.chapter-book-screen');
    book.classList.remove('is-arriving');
    book.classList.add('is-ready');
  }
}

function renderCheckpointTabs() {
  const nav = document.querySelector('#checkpoint-tabs');
  nav.replaceChildren();
  checkpoints.forEach((id, index) => {
    const node = sceneFor(id);
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'page-tab';
    tab.dataset.scene = id;
    tab.setAttribute('aria-pressed', String(id === selectedCheckpoint));
    tab.setAttribute('aria-label', `${local(node.chapter)} — ${local(node.title)}`);
    const number = document.createElement('span');
    number.className = 'tab-number';
    number.textContent = String(index + 1).padStart(2, '0');
    const ornament = document.createElement('span');
    ornament.className = 'tab-ornament';
    ornament.setAttribute('aria-hidden', 'true');
    ornament.textContent = '✧';
    const label = document.createElement('span');
    label.className = 'tab-label';
    label.textContent = local(node.title);
    tab.append(ornament, number, label);
    tab.addEventListener('click', () => selectCheckpoint(id));
    nav.append(tab);
  });
  document.querySelector('#checkpoint-count').textContent = String(checkpoints.length).padStart(2, '0');
}

function selectCheckpoint(id, animate = true) {
  if (!checkpoints.includes(id)) return;
  selectedCheckpoint = id;
  const node = sceneFor(id);
  document.querySelectorAll('.page-tab').forEach((tab) => {
    const selected = tab.dataset.scene === id;
    tab.classList.toggle('is-current', selected);
    tab.setAttribute('aria-pressed', String(selected));
  });
  const page = document.querySelector('#checkpoint-page');
  page.classList.remove('is-changing');
  if (animate && !reducedMotion.matches) void page.offsetWidth;
  page.classList.toggle('is-changing', animate && !reducedMotion.matches);
  page.querySelector('#checkpoint-art')?.style.setProperty('--checkpoint-art', `url("${artFor(node)}")`);
  page.querySelector('#checkpoint-caption').textContent = local(node.place);
  page.querySelector('#checkpoint-chapter').textContent = local(node.chapter);
  page.querySelector('#checkpoint-title').textContent = local(node.title);
  page.querySelector('#checkpoint-excerpt').textContent = local(node.text);
  page.querySelector('#checkpoint-folio').textContent = `${L().page} · ${String(checkpoints.indexOf(id) + 1).padStart(2, '0')} / ${String(checkpoints.length).padStart(2, '0')}`;
  const launch = document.querySelector('#launch-chapter');
  launch.disabled = launchLocked;
}

function launchSelectedChapter() {
  if (launchLocked) return;
  const saved = progressNow();
  if ((saved || playGame.getSaveStatus(GAME_ID) === 'incompatible') && !window.confirm(L().startOverConfirm)) return;
  const book = document.querySelector('.chapter-book-screen');
  const page = document.querySelector('#checkpoint-page');
  if (!book || !page) return;
  launchLocked = true;
  const launchButton = document.querySelector('#launch-chapter');
  launchButton.disabled = true;
  book.classList.add('is-launching');
  launchTimer = window.setTimeout(() => {
    launchTimer = 0;
    launchLocked = false;
    enterGame(selectedCheckpoint, { fromMenu: true, newSession: true });
  }, reducedMotion.matches ? 0 : 720);
}

function buildPage(id) {
  const node = sceneFor(id);
  const goalText = (node.objective ? local(node.objective) : activeObjective) || '';
  const article = document.createElement('article');
  article.className = 'story-leaf';
  article.tabIndex = -1;
  article.inert = true;
  article.setAttribute('aria-hidden', 'true');
  const paper = document.createElement('div');
  paper.className = 'story-paper';
  const illustration = document.createElement('div');
  illustration.className = 'page-illustration';
  illustration.setAttribute('role', 'img');
  illustration.setAttribute('aria-label', local(node.place) || local(node.title) || L().rights);
  illustration.style.setProperty('--page-art', `url("${artFor(node)}")`);
  const caption = document.createElement('span');
  caption.className = 'illustration-caption';
  caption.textContent = local(node.place);
  illustration.append(caption);
  const topOrnament = document.createElement('div');
  topOrnament.className = 'page-top-ornament';
  topOrnament.setAttribute('aria-hidden', 'true');
  topOrnament.innerHTML = '<i></i><span>✦</span><i></i>';
  const body = document.createElement('div');
  body.className = 'page-body';
  const chapter = document.createElement('p');
  chapter.className = 'story-chapter';
  chapter.textContent = local(node.chapter);
  const heading = document.createElement('h1');
  heading.className = 'story-title';
  heading.textContent = local(node.title);
  const separator = document.createElement('div');
  separator.className = 'page-rule';
  separator.setAttribute('aria-hidden', 'true');
  separator.innerHTML = '<i></i><span>❧</span><i></i>';
  const text = document.createElement('p');
  text.className = 'story-text';
  text.textContent = local(node.text);
  const folio = document.createElement('div');
  folio.className = 'page-folio';
  const work = document.createElement('span');
  work.textContent = L().finish;
  const number = document.createElement('span');
  number.textContent = String(sceneIds().indexOf(id) + 1).padStart(2, '0');
  folio.append(work, number);
  body.append(chapter, heading, separator, text);
  if (goalText) {
    const goal = document.createElement('p');
    goal.className = 'page-objective';
    goal.setAttribute('aria-hidden', 'true');
    goal.textContent = goalText;
    body.append(goal);
  }
  body.append(folio);
  const cornerA = document.createElement('span');
  cornerA.className = 'page-corner page-corner-top';
  cornerA.setAttribute('aria-hidden', 'true');
  cornerA.textContent = '❦';
  const cornerB = document.createElement('span');
  cornerB.className = 'page-corner page-corner-bottom';
  cornerB.setAttribute('aria-hidden', 'true');
  cornerB.textContent = '❦';
  paper.append(topOrnament, illustration, body, cornerA, cornerB);
  article.append(paper);
  article.setAttribute('aria-label', `${local(node.title)}. ${local(node.text)}`);
  const pageOptions = node.choices || [];
  const optionsDescription = pageOptions.length
    ? pageOptions.map((option) => `${option.text}${option.hint ? ` — ${local(option.hint)}` : ''}${option.available ? '' : `, ${L().choiceUnavailable}`}`).join('. ')
    : node.left && node.right
      ? `${L().left}: ${local(node.left.text)}${node.left.available ? '' : `, ${L().choiceUnavailable}`}. ${L().right}: ${local(node.right.text)}${node.right.available ? '' : `, ${L().choiceUnavailable}`}.`
      : L().continueSwipe;
  article.setAttribute('aria-description', `${goalText ? `${L().goal}: ${goalText}. ` : ''}${optionsDescription}`);
  return article;
}

function renderGameShell(initialScene, entering) {
  clearAtmosphere();
  isTurning = false;
  pointerSession = null;
  setView('game');
  applyPresentation();
  app.innerHTML = `
    <section id="gameplay" class="gameplay${entering ? ' is-entering' : ''}" aria-label="${L().finish}">
      <canvas id="scene-canvas" aria-hidden="true"></canvas>
      <div class="scene-grade" aria-hidden="true"></div><div class="scene-grain" aria-hidden="true"></div>
      <a id="back-menu" class="back-menu" href="#menu" aria-label="${L().menu}"><span aria-hidden="true">←</span> ${L().menu}</a>
      <header class="scene-heading" aria-hidden="true"><span class="scene-heading-kicker" id="scene-chapter"></span><i></i><strong id="scene-place"></strong><span id="scene-number" class="scene-number"></span></header>
      <div id="book-composition" class="book-composition">
        <aside id="decision-left" class="decision-note decision-left" aria-label="${L().left}"><span class="decision-gesture">← / ↑</span><strong id="decision-left-text"></strong></aside>
        <div id="book-stage" class="book-stage"><div class="book-cover-shadow" aria-hidden="true"></div><div class="book-spine" aria-hidden="true"></div><div id="leaf-viewport" class="leaf-viewport" role="group" aria-label="${L().pageHint}"></div></div>
        <aside id="decision-right" class="decision-note decision-right" aria-label="${L().right}"><span class="decision-gesture">→ / ↓</span><strong id="decision-right-text"></strong></aside>
        <p id="swipe-note" class="swipe-note" aria-hidden="true"></p>
        <div id="choice-ring" class="choice-ring" role="group" aria-label="${L().pageHint}"></div>
      </div>
      <p class="keyboard-note" aria-hidden="true">${L().keyboard}</p>
    </section>`;

  const stage = document.querySelector('#gameplay');
  const leafViewport = document.querySelector('#leaf-viewport');
  frontPage = buildPage(initialScene);
  frontPage.classList.add('is-front');
  frontPage.inert = false;
  frontPage.tabIndex = 0;
  frontPage.setAttribute('aria-hidden', 'false');
  underPage = buildPage(initialScene);
  underPage.classList.add('is-under');
  underPage.inert = true;
  leafViewport.append(underPage, frontPage);
  bindPageGestures(stage, leafViewport);
  document.querySelector('#back-menu').addEventListener('click', (event) => { event.preventDefault(); renderHome(); });
  resizeAtmosphere();
  setSceneLabels(initialScene);
  updateSceneAtmosphere(initialScene);
  setTimeout(() => {
    if (!stage.isConnected) return;
    stage.classList.remove('is-entering');
  }, reducedMotion.matches ? 40 : 800);
  frontPage.addEventListener('animationend', (event) => {
    if (event.animationName === 'page-arrives') stage.classList.remove('is-entering');
  });
}

function renderRecovery() {
  // A broken scene must never leave an empty screen: say it plainly and offer the way out.
  setView('game');
  app.innerHTML = `
    <section class="recovery" role="alert">
      <p class="recovery-text">${L().renderFailed}</p>
      <button type="button" class="recovery-button">${L().menu}</button>
    </section>`;
  app.querySelector('.recovery-button').addEventListener('click', () => renderHome());
}

function enterGame(id, { fromMenu = false, newSession = false } = {}) {
  const validId = sceneFor(id) ? id : checkpoints[0];
  const sessionId = `${GAME_ID}:browser-session`;
  if (newSession) {
    pageHistory = [];
    playGame.clearHistory(game);
    gameSession = playGame.startSession(game, sessionId, validId);
  } else {
    gameSession = playGame.resumeSession(game, sessionId) || playGame.startSession(game, sessionId, validId);
    if (gameSession.sceneId !== validId) gameSession = { ...gameSession, sceneId: validId };
  }
  currentScene = validId;
  activeObjective = local(sceneFor(validId).objective) || '';
  saveCurrentScene(validId, newSession ? validId : null);
  try {
    renderGameShell(validId, fromMenu);
  } catch (error) {
    console.error('scene render failed', validId, error);
    renderRecovery();
    return;
  }
  paintScene(performance.now());
  announce(`${local(sceneFor(validId).title)} — ${local(sceneFor(validId).text)}`);
  frontPage.focus({ preventScroll: true });
  if (sceneFor(validId)?.endingKind) renderEnding(validId);
}

function optionDirectionLabels(node) {
  const options = node.choices || [];
  const isLegacyPair = options.length === 2 && options.every((option) => option.direction);
  return isLegacyPair ? ['← / ↑', '→ / ↓'] : ['←', '↑', '→', '↓'].slice(0, options.length);
}

let layoutStylesChecked = false;
/* Development safety net: if the page is running with a stale stylesheet, the notes would pile
   up in one corner. Reload the sheet once with a fresh query instead of looking broken. */
function ensureLayoutStyles() {
  if (layoutStylesChecked) return;
  const ring = document.querySelector('#choice-ring');
  if (!ring) return;
  layoutStylesChecked = true;
  if (window.getComputedStyle(ring).position === 'absolute') return;
  if (!import.meta.env?.DEV) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `./src/style.css?refresh=${Date.now()}`;
  document.head.append(link);
}

function renderChoiceNotes(node) {
  const ring = document.querySelector('#choice-ring');
  if (!ring) return;
  const options = node.choices || [];
  const isLegacyPair = options.length === 2 && options.every((option) => option.direction);
  ring.replaceChildren();
  ring.hidden = !options.length || isLegacyPair;
  if (ring.hidden) return;
  const positions = optionPositions(options.length);
  options.forEach((option, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `choice-note choice-${positions[index]}`;
    button.dataset.choiceId = option.id;
    button.setAttribute('aria-disabled', String(!option.available));
    if (!option.available) button.classList.add('is-unavailable');
    const label = document.createElement('strong');
    label.textContent = option.text;
    button.append(label);
    button.setAttribute('aria-label', `${option.text}${option.available ? '' : `, ${L().choiceUnavailable}`}`);
    button.addEventListener('click', () => chooseOption(option.id));
    ring.append(button);
  });
}

function setSceneLabels(id) {
  const node = sceneFor(id);
  if (node.objective) activeObjective = local(node.objective);
  document.querySelector('#scene-chapter').textContent = local(node.chapter);
  document.querySelector('#scene-place').textContent = local(node.place);
  document.querySelector('#scene-number').textContent = `${L().page} · ${String(sceneIds().indexOf(id) + 1).padStart(2, '0')}`;
  const options = node.choices || [];
  const isLegacyPair = options.length === 2 && options.every((option) => option.direction);
  const hasChoices = options.length > 0;
  const left = document.querySelector('#decision-left');
  const right = document.querySelector('#decision-right');
  const composition = document.querySelector('#book-composition');
  left.hidden = !isLegacyPair;
  right.hidden = !isLegacyPair;
  composition.classList.toggle('has-decisions', hasChoices);
  composition.classList.toggle('has-options', hasChoices && !isLegacyPair);
  const legacyLeft = isLegacyPair ? options[0] : null;
  const legacyRight = isLegacyPair ? options[1] : null;
  document.querySelector('#decision-left-text').textContent = legacyLeft ? legacyLeft.text : '';
  document.querySelector('#decision-right-text').textContent = legacyRight ? legacyRight.text : '';
  left.setAttribute('aria-label', `${L().left}: ${legacyLeft ? legacyLeft.text : ''}${legacyLeft && !legacyLeft.available ? `, ${L().choiceUnavailable}` : ''}`);
  right.setAttribute('aria-label', `${L().right}: ${legacyRight ? legacyRight.text : ''}${legacyRight && !legacyRight.available ? `, ${L().choiceUnavailable}` : ''}`);
  left.setAttribute('aria-disabled', String(Boolean(legacyLeft) && !legacyLeft.available));
  right.setAttribute('aria-disabled', String(Boolean(legacyRight) && !legacyRight.available));
  renderChoiceNotes(node);
  ensureLayoutStyles();
  const swipeNote = document.querySelector('#swipe-note');
  swipeNote.textContent = hasChoices ? L().pageHint : node.next ? L().continueSwipe : node.endingKind ? L().endingSwipe : L().contentEnd;
  switchMusicTheme(node.musicTheme || game.manifest.musicTheme || 'ambient');
  applyPresentation();
  document.title = `${local(node.title)} · ${L().title}`;
}

function preparePage(page, id) {
  const fresh = buildPage(id);
  page.replaceChildren(...fresh.children);
  page.setAttribute('aria-label', fresh.getAttribute('aria-label'));
  page.setAttribute('aria-description', fresh.getAttribute('aria-description'));
}

function turnTo(destination, direction, nextSession = null) {
  if (isTurning || !sceneFor(destination)) return;
  isTurning = true;
  const previousSession = gameSession;
  if (nextSession) gameSession = nextSession;
  try { preparePage(underPage, destination); }
  finally { gameSession = previousSession; }
  underPage.className = 'story-leaf is-under is-ready';
  underPage.inert = true;
  underPage.tabIndex = -1;
  underPage.setAttribute('aria-hidden', 'false');
  const outgoing = frontPage;
  outgoing.style.setProperty('--drag-x', outgoing.style.getPropertyValue('--drag-x') || '0px');
  outgoing.style.setProperty('--drag-y', outgoing.style.getPropertyValue('--drag-y') || '0px');
  outgoing.classList.remove('is-dragging');
  outgoing.classList.add(`slide-${direction}`);
  underPage.classList.add('enter-up');
  const duration = reducedMotion.matches ? 0 : 380;
  window.setTimeout(() => {
    if (!outgoing.isConnected || !underPage.isConnected) return;
    outgoing.className = 'story-leaf is-under';
    outgoing.inert = true;
    outgoing.tabIndex = -1;
    outgoing.setAttribute('aria-hidden', 'true');
    outgoing.removeAttribute('style');
    underPage.className = 'story-leaf is-front';
    underPage.inert = false;
    underPage.tabIndex = 0;
    underPage.setAttribute('aria-hidden', 'false');
    frontPage = underPage;
    underPage = outgoing;
    currentScene = destination;
    if (nextSession) gameSession = nextSession;
    isTurning = false;
    saveCurrentScene(destination);
    setSceneLabels(destination);
    updateSceneAtmosphere(destination);
    frontPage.focus({ preventScroll: true });
    announce(`${local(sceneFor(destination).title)} — ${local(sceneFor(destination).text)}`);
    if (sceneFor(destination)?.endingKind) {
      window.setTimeout(() => {
        if (view === 'game' && currentScene === destination) renderEnding(destination);
      }, reducedMotion.matches ? 0 : 1500);
    }
  }, duration);
}

function directionFor(dx, dy) {
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
}

function optionPositions(count) {
  if (count <= 1) return ['up'];
  if (count === 2) return ['left', 'right'];
  if (count === 3) return ['left', 'up', 'right'];
  return ['left', 'up', 'right', 'down'];
}

function optionIndexForDirection(node, direction) {
  const options = node.choices || [];
  const isLegacyPair = options.length === 2 && options.every((option) => option.direction);
  if (isLegacyPair) return direction === 'left' || direction === 'up' ? 0 : 1;
  const positions = optionPositions(options.length);
  const exact = positions.indexOf(direction);
  if (exact >= 0) return exact;
  if (direction === 'down') return positions.length - 1;
  if (direction === 'up') return Math.min(1, positions.length - 1);
  return 0;
}

function chooseOption(choiceId, direction = 'up') {
  if (isTurning) return;
  const node = sceneFor(currentScene);
  if (!node) return;
  const option = (node.choices || []).find((entry) => entry.id === choiceId);
  if (!option || !option.available) { announce(L().choiceUnavailable); return; }
  const transition = playGame.selectChoice(game, gameSession, choiceId);
  if (!transition.ok) { announce(L().choiceUnavailable); return; }
  pageHistory.push(currentScene);
  turnTo(transition.session.sceneId, direction, transition.session);
}

function chooseByDirection(direction) {
  if (isTurning) return;
  const node = sceneFor(currentScene);
  if (!node) return;
  const options = node.choices || [];
  if (options.length) {
    const index = optionIndexForDirection(node, direction);
    const option = options[index];
    if (!option) return;
    chooseOption(option.id, direction);
    return;
  }
  const transition = playGame.continueSession(game, gameSession);
  if (transition.ok && sceneFor(transition.session.sceneId)) {
    pageHistory.push(currentScene);
    turnTo(transition.session.sceneId, direction, transition.session);
    return;
  }
  if (isEndingScene(node)) renderEnding(currentScene);
}

function bindPageGestures(stage, viewport) {
  stage.addEventListener('pointerdown', (event) => {
    if (isTurning || stage.classList.contains('is-entering') || !(event.target instanceof Element) || event.target.closest('.book-cover-shadow,.book-spine')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerSession = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, page: frontPage, dragging: false };
    try { frontPage.setPointerCapture(event.pointerId); } catch {}
  });
  stage.addEventListener('pointermove', (event) => {
    if (!pointerSession || pointerSession.pointerId !== event.pointerId) return;
    pointerSession.dx = event.clientX - pointerSession.x;
    pointerSession.dy = event.clientY - pointerSession.y;
    if (Math.hypot(pointerSession.dx, pointerSession.dy) > 7) pointerSession.dragging = true;
    if (!pointerSession.dragging) return;
    const page = pointerSession.page;
    page.classList.add('is-dragging');
    page.style.setProperty('--drag-x', `${pointerSession.dx}px`);
    page.style.setProperty('--drag-y', `${pointerSession.dy}px`);
    page.style.transform = `translate3d(${pointerSession.dx}px,${pointerSession.dy}px,0)`;
    stage.classList.toggle('dragging-left', pointerSession.dx < -22);
    stage.classList.toggle('dragging-right', pointerSession.dx > 22);
  });
  const release = (event, cancelled = false) => {
    if (!pointerSession || pointerSession.pointerId !== event.pointerId) return;
    const session = pointerSession;
    pointerSession = null;
    stage.classList.remove('dragging-left', 'dragging-right');
    if (!cancelled && session.dragging && Math.hypot(session.dx, session.dy) >= 54) chooseByDirection(directionFor(session.dx, session.dy));
    else {
      session.page.classList.remove('is-dragging');
      session.page.style.transform = '';
      session.page.style.removeProperty('--drag-x');
      session.page.style.removeProperty('--drag-y');
      if (!cancelled && !session.dragging && isEndingScene(sceneFor(currentScene))) renderEnding(currentScene);
    }
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', (event) => release(event, true));
  stage.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[event.key];
    if (direction) { event.preventDefault(); chooseByDirection(direction); }
  });
  viewport.addEventListener('click', (event) => {
    if (event.target === viewport) frontPage.focus({ preventScroll: true });
  });
}

function isEndingScene(node) {
  return Boolean(node) && (Boolean(node.endingKind) || !node.place);
}

function renderEnding(id) {
  clearAtmosphere();
  const node = sceneFor(id);
  const progress = progressNow();
  setView('ending');
  app.innerHTML = `<section class="ending-view"><div class="ending-art" aria-hidden="true"></div><div class="ending-wash" aria-hidden="true"></div><article class="ending-leaf"><span class="ending-mark" aria-hidden="true">✦</span><p id="ending-type" class="ending-kicker"></p><h1 id="ending-title"></h1><div class="leaf-rule" aria-hidden="true"><i></i><span>❧</span><i></i></div><p id="ending-copy" class="ending-copy"></p><div class="ending-actions"><button id="ending-checkpoint" class="ending-button" type="button"></button><button id="ending-restart" class="ending-link" type="button"></button><button id="ending-menu" class="ending-link" type="button"></button></div></article></section>`;
  document.querySelector('#ending-type').textContent = local(node.endingLabel) || (node.endingKind === 'open' ? L().openEnding : node.endingKind === 'alternative' ? L().ending : L().finish);
  document.querySelector('#ending-title').textContent = local(node.title);
  document.querySelector('#ending-copy').textContent = local(node.text);
  const art = document.querySelector('.ending-art');
  if (art && typeof artFor === 'function') art.style.backgroundImage = `url("${artFor(node)}")`;
  document.querySelector('#ending-checkpoint').textContent = L().checkpoint;
  document.querySelector('#ending-restart').textContent = L().beginAgain;
  document.querySelector('#ending-menu').textContent = L().home;
  document.querySelector('#ending-checkpoint').hidden = !progress;
  document.querySelector('#ending-checkpoint').addEventListener('click', () => openChapterBook(progress?.checkpoint || checkpoints[0], true));
  document.querySelector('#ending-restart').addEventListener('click', () => openChapterBook(checkpoints[0], true));
  document.querySelector('#ending-menu').addEventListener('click', renderHome);
}

function openLedger() {
  if (ledgerCloseTimer) window.clearTimeout(ledgerCloseTimer);
  ledgerCloseTimer = 0;
  const panel = document.querySelector('#ledger-overlay');
  const history = (progressStore?.readChoices(GAME_ID) || []).filter((entry) => {
    const node = sceneFor(entry.sceneId);
    if (!node?.keyChoice) return false;
    if (node.choices?.some((option) => option.id === entry.choiceId)) return true;
    return (entry.choiceId === 'left' || entry.choiceId === 'right') && Boolean(node[entry.choiceId]);
  });
  panel.innerHTML = `
    <div class="ledger-book">
      <article class="ledger-page ledger-preface">
        <p class="ledger-kicker">${ledgerLabel()}</p><h2>${L().finish}</h2><div class="ledger-flourish" aria-hidden="true">❧</div>
        <p id="ledger-description">${L().ledgerIntro}</p><button id="ledger-back" class="leaf-bookmark ledger-back" type="button">${L().closeLedger}</button>
      </article>
      <article class="ledger-page ledger-entries-page">
        <button id="ledger-close" class="ledger-close" type="button" aria-label="${L().closeLedger}">×</button>
        <p class="ledger-kicker">${L().keyChoices} · ${String(history.length).padStart(2, '0')}</p><h2 id="ledger-heading">${L().ledgerTitle}</h2>
        <ol id="ledger-entries" class="ledger-entries"></ol><p id="ledger-empty" class="ledger-empty" hidden>${L().emptyLedger}</p><span class="ledger-folio" aria-hidden="true">✦</span>
      </article>
    </div>`;
  const list = panel.querySelector('#ledger-entries');
  panel.querySelector('#ledger-empty').hidden = history.length > 0;
  history.forEach((entry, index) => {
    const node = sceneFor(entry.sceneId);
    const option = node?.choices?.find((entry2) => entry2.id === entry.choiceId) || (entry.choiceId === 'left' || entry.choiceId === 'right' ? node?.[entry.choiceId] : null);
    if (!node || !option) return;
    const item = document.createElement('li');
    const number = document.createElement('span');
    number.className = 'ledger-number';
    number.textContent = String(index + 1).padStart(2, '0');
    const content = document.createElement('div');
    const chapter = document.createElement('small');
    chapter.className = 'ledger-chapter';
    chapter.textContent = local(node.chapter);
    const title = document.createElement('strong');
    title.textContent = local(node.title);
    const choice = document.createElement('p');
    choice.textContent = local(option.text);
    content.append(chapter, title, choice);
    item.append(number, content);
    list.append(item);
  });
  panel.hidden = false;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'ledger-heading');
  panel.setAttribute('aria-describedby', 'ledger-description');
  panel.classList.remove('is-closing');
  void panel.offsetWidth;
  panel.classList.add('is-open');
  panel.querySelector('#ledger-back').addEventListener('click', closeLedger);
  panel.querySelector('#ledger-close').addEventListener('click', closeLedger);
  panel.onkeydown = (event) => {
    if (event.key !== 'Tab') return;
    const focusable = [...panel.querySelectorAll('button:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')];
    if (!focusable.length) { event.preventDefault(); panel.focus(); return; }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  panel.querySelector('#ledger-close')?.focus();
}

function closeLedger() {
  const panel = document.querySelector('#ledger-overlay');
  if (!panel || panel.hidden) return;
  document.querySelector('#open-ledger')?.focus();
  panel.removeAttribute('aria-modal');
  panel.classList.remove('is-open');
  panel.classList.add('is-closing');
  ledgerCloseTimer = window.setTimeout(() => {
    ledgerCloseTimer = 0;
    panel.hidden = true;
    panel.classList.remove('is-closing');
  }, reducedMotion.matches ? 0 : 620);
}

function loadImage(url) {
  if (!imageCache.has(url)) {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    imageCache.set(url, new Promise((resolve) => {
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      if (image.complete && image.naturalWidth) resolve(image);
    }));
  }
  return imageCache.get(url);
}

function updateSceneAtmosphere(id) {
  const imageUrl = artFor(sceneFor(id));
  const image = loadImage(imageUrl);
  image.then((loaded) => {
    if (currentScene !== id || !loaded) return;
    if (loaded === sceneImage) { incomingSceneImage = loaded; sceneImageMix = 1; return; }
    incomingSceneImage = loaded;
    sceneImageMix = 0;
    if (reducedMotion.matches) {
      sceneImage = loaded;
      sceneImageMix = 1;
      paintScene(performance.now());
    }
  });
}

function resizeAtmosphere() {
  const canvas = document.querySelector('#scene-canvas');
  if (!canvas) return;
  const bounds = canvas.getBoundingClientRect();
  canvasSize = { width: Math.max(1, bounds.width), height: Math.max(1, bounds.height), ratio: Math.min(window.devicePixelRatio || 1, 1.6) };
  canvas.width = Math.round(canvasSize.width * canvasSize.ratio);
  canvas.height = Math.round(canvasSize.height * canvasSize.ratio);
  paintScene(performance.now());
}

function paintScene(time = performance.now()) {
  const canvas = document.querySelector('#scene-canvas');
  if (!canvas || !canvasSize.width) return;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return;
  const { width, height, ratio } = canvasSize;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.fillStyle = '#19130e';
  context.fillRect(0, 0, width, height);
  const draw = (image, alpha = 1) => {
    if (!image?.naturalWidth) return;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight) * (1.07 + Math.sin(time * .00012) * .005);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    context.save();
    context.globalAlpha = alpha;
    context.filter = 'blur(8px) saturate(.78) brightness(.66)';
    context.drawImage(image, (width - w) / 2 + pointerPosition.x * 9, (height - h) / 2 + pointerPosition.y * 7, w, h);
    context.restore();
  };
  draw(sceneImage);
  if (incomingSceneImage && incomingSceneImage !== sceneImage) {
    sceneImageMix = Math.min(1, sceneImageMix + .045);
    draw(incomingSceneImage, sceneImageMix);
    if (sceneImageMix >= 1) sceneImage = incomingSceneImage;
  }
  context.fillStyle = 'rgba(18,13,9,.28)';
  context.fillRect(0, 0, width, height);
  const wash = context.createRadialGradient(width * (.46 + pointerPosition.x * .04), height * .44, 10, width * .5, height * .46, Math.max(width, height) * .7);
  wash.addColorStop(0, 'rgba(193,139,72,.03)');
  wash.addColorStop(1, 'rgba(9,7,5,.5)');
  context.fillStyle = wash;
  context.fillRect(0, 0, width, height);
  const particles = 13;
  for (let index = 0; index < particles; index += 1) {
    const phase = time * .00012 + index * 2.37;
    const x = ((index * .173 + Math.sin(phase) * .045) % 1) * width;
    const y = (1 - ((time * (.000018 + index % 4 * .000003) + index * .127) % 1)) * height;
    context.beginPath();
    context.fillStyle = `rgba(242,202,139,${.14 + (index % 3) * .07})`;
    context.arc(x, y, index % 5 === 0 ? 1.7 : 1.1, 0, Math.PI * 2);
    context.fill();
  }
  if (!reducedMotion.matches) {
    atmosphereFrame = requestAnimationFrame((nextTime) => {
      if (nextTime - atmosphereLastPaint >= 32) {
        atmosphereLastPaint = nextTime;
        paintScene(nextTime);
      } else {
        atmosphereFrame = requestAnimationFrame(() => paintScene(performance.now()));
      }
    });
  }
}

function trackPointer(event) {
  pointerPosition = { x: event.clientX / window.innerWidth - .5, y: event.clientY / window.innerHeight - .5 };
}
function redrawAtmosphere() {
  if (!currentScene) return;
  if (atmosphereFrame) cancelAnimationFrame(atmosphereFrame);
  atmosphereFrame = 0;
  paintScene(performance.now());
}

function toggleLanguage() {
  language = language === 'ru' ? 'en' : 'ru';
  try { storage?.setItem('roots-language', language); } catch {}
  setHeader();
  if (view === 'home') renderHome();
  else if (view === 'book') {
    const ledgerOpen = !document.querySelector('#ledger-overlay')?.hidden;
    createBookMarkup();
    if (ledgerOpen) openLedger();
  } else if (view === 'game') {
    renderGameShell(currentScene, false);
    paintScene(performance.now());
  } else if (view === 'ending') renderEnding(currentScene);
}

async function toggleSound() {
  if (soundEnabled) {
    soundEnabled = false;
    if (audioTimer) clearInterval(audioTimer);
    audioTimer = 0;
    playMusicBeat = null;
    if (audioGain && audioContext) audioGain.gain.setTargetAtTime(0, audioContext.currentTime, .13);
    setHeader();
    return;
  }
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) throw new Error('Web Audio is unavailable');
    audioContext ||= new Context();
    await audioContext.resume();
    if (audioContext.state !== 'running') throw new Error('Audio context did not start');
    audioGain = audioContext.createGain();
    audioGain.gain.value = .0001;
    audioGain.connect(audioContext.destination);
    audioGain.gain.setTargetAtTime(.12, audioContext.currentTime, .18);
    const playNote = (frequency, duration, volume, type) => {
      const start = audioContext.currentTime;
      const oscillator = audioContext.createOscillator();
      const envelope = audioContext.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(volume, start + .07);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
      oscillator.connect(envelope).connect(audioGain);
      oscillator.start(start);
      oscillator.stop(start + duration + .03);
    };
    playMusicBeat = () => {
      if (!soundEnabled || audioContext.state !== 'running') return;
      const { notes, bass } = musicSequence(currentMusicTheme);
      playNote(notes[audioStep % notes.length], .8, .08, 'triangle');
      if (audioStep % 2 === 0) playNote(bass[Math.floor(audioStep / 2) % bass.length], 1.15, .045, 'sine');
      audioStep += 1;
    };
    soundEnabled = true;
    playMusicBeat();
    audioTimer = window.setInterval(playMusicBeat, 640);
    if (audioWarning) audioWarning.textContent = '';
    setHeader();
  } catch {
    soundEnabled = false;
    setHeader();
    if (audioWarning) audioWarning.textContent = L().soundError;
  }
}

function handleGlobalKeys(event) {
  if (event.key === 'Escape') {
    const ledger = document.querySelector('#ledger-overlay');
    if (ledger && !ledger.hidden) { closeLedger(); return; }
    if (view === 'book') { renderHome(); return; }
    if (view === 'game' && pageHistory.length) {
      const previous = pageHistory.pop();
      turnTo(previous, 'down');
    }
  }
}

document.querySelector('#brand-home').addEventListener('click', (event) => {
  event.preventDefault();
  if (view !== 'home') renderHome();
});
languageButton.addEventListener('click', toggleLanguage);
glitchToggle?.addEventListener('click', () => {
  glitchEnabled = !glitchEnabled;
  try { storage?.setItem('roots-glitch', glitchEnabled ? 'on' : 'off'); } catch {}
  applyPresentation();
});
soundButton.addEventListener('click', toggleSound);
document.addEventListener('keydown', handleGlobalKeys);
window.addEventListener('pointermove', trackPointer, { passive: true });
window.addEventListener('resize', resizeAtmosphere, { passive: true });
reducedMotion.addEventListener('change', redrawAtmosphere);
window.addEventListener('pagehide', () => {
  clearAtmosphere();
  if (audioTimer) clearInterval(audioTimer);
  if (audioContext?.state !== 'closed') void audioContext?.close();
});
setHeader();
openDeepLink() || renderHome();

/** Draft stories are hidden from the catalog but stay openable for previews and QA. */
function openDeepLink() {
  const match = /story=([a-z0-9-]+)/.exec(window.location.hash);
  if (!match) return false;
  // The registry keeps every package, published or not, so a link always finds its manifest.
  const target = gameRegistry.allGames().find((entry) => entry.manifest.id === match[1]);
  if (!target) return false;
  activateGame(target.manifest.id);
  selectedGameId = target.manifest.id;
  selectedCheckpoint = target.manifest.entryPoint;
  setHeader();
  openChapterBook(target.manifest.entryPoint, true);
  return true;
}
