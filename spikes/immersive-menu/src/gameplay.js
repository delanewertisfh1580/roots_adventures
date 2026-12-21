import { story } from '../../../src/story.js';
import { locationArt } from '../../../src/locations.js';
import './gameplay.css';

const stage = document.querySelector('#gameplay');
const canvas = document.querySelector('#scene-canvas');
const context = canvas.getContext('2d', { alpha: false });
const bookStage = document.querySelector('#book-stage');
const leafViewport = document.querySelector('#leaf-viewport');
const bookComposition = document.querySelector('#book-composition');
const pageTemplate = document.querySelector('#page-template');
const status = document.querySelector('#screen-reader-status');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const gameId = new URLSearchParams(window.location.search).get('game') || 'roots';
try {
  if (sessionStorage.getItem('roots:gameplay-arrival') === '1') {
    stage.classList.add('is-entering');
    sessionStorage.removeItem('roots:gameplay-arrival');
  }
} catch {
  // The initial page still renders normally when session storage is unavailable.
}
const statsKey = `roots-adventures:history:v1:${gameId}`;
const imageCache = new Map();
const copy = {
  ru: { swipe: 'Свайпни страницу в направлении выбора', continue: 'ЛИСТАЙ ДАЛЬШЕ', end: 'К ИСТОРИИ РУТСА', checkpoint: '✦ КОНТРОЛЬНАЯ ТОЧКА', page: 'СТРАНИЦА', folio: 'ПРИКЛЮЧЕНИЯ РУТСА' },
  en: { swipe: 'Swipe the page towards your choice', continue: 'TURN THE PAGE TO CONTINUE', end: 'RETURN TO ROOTS’ STORY', checkpoint: '✦ CHECKPOINT', page: 'PAGE', folio: 'THE ADVENTURES OF ROOTS' },
};
let language = 'ru';
const requestedScene = new URLSearchParams(window.location.search).get('scene');
let sceneId = story[requestedScene] ? requestedScene : 'c01';
let history = [];
let frontPage = pageTemplate.content.firstElementChild.cloneNode(true);
let underPage = pageTemplate.content.firstElementChild.cloneNode(true);
let currentImage = null;
let nextImage = null;
let imageMix = 1;
let pointer = { x: 0, y: 0 };
let canvasWidth = 0;
let canvasHeight = 0;
let pixelRatio = 1;
let animationFrame = 0;
let activePointer = null;
let dragging = false;
let turning = false;

frontPage.classList.add('is-front');
if (stage.classList.contains('is-entering')) {
  frontPage.addEventListener('animationend', (event) => {
    if (event.animationName === 'slide-in-up') stage.classList.remove('is-entering');
  });
  window.setTimeout(() => stage.classList.remove('is-entering'), reducedMotion.matches ? 50 : 850);
}
frontPage.setAttribute('aria-hidden', 'false');
frontPage.tabIndex = 0;
frontPage.inert = false;
underPage.classList.add('is-under');
leafViewport.append(underPage, frontPage);

const t = (value) => typeof value === 'string' ? value : value?.[language] ?? '';
const labels = () => copy[language];

function recordKeyChoice(sceneId, choiceId) {
  const node = story[sceneId];
  if (!node?.keyChoice) return;
  try {
    const stored = JSON.parse(localStorage.getItem(statsKey) || 'null');
    const keyChoices = stored?.gameId === gameId && Array.isArray(stored.keyChoices) ? stored.keyChoices : [];
    keyChoices.push({
      sceneId,
      sceneTitle: t(node.title),
      chapter: t(node.chapter),
      choiceId,
      choiceText: t(node[choiceId].text),
    });
    localStorage.setItem(statsKey, JSON.stringify({ gameId, keyChoices }));
  } catch {
    // Gameplay remains playable if browser storage is unavailable.
  }
}

const sceneArt = (node) => {
  const filename = locationArt[t(node?.place)] || 'tavern-interior.jpg';
  return filename === 'tavern.png' ? 'tavern-interior.jpg' : filename;
};

function loadImage(filename) {
  if (!imageCache.has(filename)) {
    const image = new Image();
    image.decoding = 'async';
    image.src = `/${filename}`;
    imageCache.set(filename, image.decode().then(() => image).catch(() => null));
  }
  return imageCache.get(filename);
}

async function updateSceneArt(id) {
  const filename = sceneArt(story[id]);
  const image = await loadImage(filename);
  if (sceneId !== id) return;
  if (image === currentImage) {
    nextImage = image;
    imageMix = 1;
    return;
  }
  nextImage = image;
  imageMix = image ? 0 : 1;
  if (!image) currentImage = null;
  if (reducedMotion.matches) {
    currentImage = image;
    imageMix = 1;
    paintScene(performance.now());
  }
}

function resize() {
  const bounds = stage.getBoundingClientRect();
  canvasWidth = Math.max(1, bounds.width);
  canvasHeight = Math.max(1, bounds.height);
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvasWidth * pixelRatio);
  canvas.height = Math.round(canvasHeight * pixelRatio);
  paintScene(performance.now());
}

function drawAtmosphere(image, time, alpha = 1) {
  if (!image?.naturalWidth) return;
  const scale = Math.max(canvasWidth / image.naturalWidth, canvasHeight / image.naturalHeight) * (1.07 + Math.sin(time * .00012) * .006);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  const x = (canvasWidth - w) / 2 + pointer.x * canvasWidth * .014;
  const y = (canvasHeight - h) / 2 + pointer.y * canvasHeight * .014;
  context.save();
  context.globalAlpha = alpha;
  context.filter = 'blur(18px) brightness(.45) saturate(.68)';
  context.drawImage(image, x - 24, y - 24, w + 48, h + 48);
  context.filter = 'none';
  context.restore();
}

function drawAmbience(time) {
  const lightX = canvasWidth * (.69 + pointer.x * .025);
  const lightY = canvasHeight * .27;
  const light = context.createRadialGradient(lightX, lightY, 0, lightX, lightY, Math.max(canvasWidth, canvasHeight) * .52);
  light.addColorStop(0, `rgba(255,198,112,${.12 + Math.sin(time * .0017) * .02})`);
  light.addColorStop(.4, 'rgba(255,166,78,.045)');
  light.addColorStop(1, 'rgba(255,166,78,0)');
  context.fillStyle = light;
  context.fillRect(0, 0, canvasWidth, canvasHeight);
  for (let index = 0; index < 38; index += 1) {
    const seedX = Math.sin(index * 83 + 17) * 10000;
    const seedY = Math.sin(index * 42.7 + 3.2) * 10000;
    const baseX = (seedX - Math.floor(seedX)) * canvasWidth;
    const baseY = (seedY - Math.floor(seedY)) * canvasHeight * .9;
    const x = (baseX + Math.sin(time * .0002 + index) * (5 + index % 9) + canvasWidth) % canvasWidth;
    const y = (baseY - time * .006 * (.9 + index % 4 * .35) + canvasHeight) % (canvasHeight * .94);
    const opacity = .15 + (Math.sin(time * .0014 + index * 3.1) + 1) * .18;
    context.beginPath();
    context.fillStyle = `rgba(255,224,166,${opacity})`;
    context.shadowColor = 'rgba(255,190,102,.62)';
    context.shadowBlur = index % 8 === 0 ? 7 : 3;
    context.arc(x, y, index % 8 === 0 ? 1.4 : .75, 0, Math.PI * 2);
    context.fill();
  }
  context.shadowBlur = 0;
  const vignette = context.createRadialGradient(canvasWidth * .5, canvasHeight * .46, canvasHeight * .12, canvasWidth * .5, canvasHeight * .46, Math.max(canvasWidth, canvasHeight) * .74);
  vignette.addColorStop(0, 'rgba(10,7,4,0)');
  vignette.addColorStop(.62, 'rgba(10,7,4,.1)');
  vignette.addColorStop(1, 'rgba(10,7,4,.56)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, canvasWidth, canvasHeight);
}

function paintScene(time) {
  if (!context || !canvasWidth || !canvasHeight) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.fillStyle = '#21160f';
  context.fillRect(0, 0, canvasWidth, canvasHeight);
  drawAtmosphere(currentImage, time);
  if (nextImage && nextImage !== currentImage) {
    drawAtmosphere(nextImage, time, imageMix);
    imageMix = Math.min(1, imageMix + .02);
    if (imageMix >= 1) currentImage = nextImage;
  }
  drawAmbience(time);
  if (!reducedMotion.matches) animationFrame = requestAnimationFrame(paintScene);
}

function setContent(page, id) {
  const node = story[id];
  const words = labels();
  const chapter = t(node.chapter) || (language === 'ru' ? 'ПУТЕШЕСТВИЕ РУТСА' : 'ROOTS’ JOURNEY');
  const place = t(node.place) || (language === 'ru' ? 'ДОРОГА' : 'THE ROAD');
  const file = sceneArt(node);
  const image = page.querySelector('.page-illustration');
  image.style.backgroundImage = `url('/${file}')`;
  image.setAttribute('aria-label', place);
  image.querySelector('.illustration-caption').textContent = place;
  page.querySelector('.page-chapter').textContent = chapter;
  page.querySelector('.page-title').textContent = t(node.title) || (language === 'ru' ? 'Дальше по пути' : 'Along the road');
  page.querySelector('.page-text').textContent = t(node.text) || '';
  page.querySelector('.page-folio span:first-child').textContent = words.folio;
  page.querySelector('.folio-number').textContent = String(Object.keys(story).indexOf(id) + 1).padStart(2, '0');
  page.setAttribute('aria-label', `${t(node.title)}. ${t(node.text)}`);
  page.setAttribute('aria-description', node.left && node.right
    ? `${language === 'ru' ? 'Влево или вверх:' : 'Left or up:'} ${t(node.left.text)}. ${language === 'ru' ? 'Вправо или вниз:' : 'Right or down:'} ${t(node.right.text)}.`
    : words.swipe);
}

function setDecisionNotes(node) {
  const hasChoices = Boolean(node.left && node.right);
  const left = document.querySelector('#left-decision');
  const right = document.querySelector('#right-decision');
  left.hidden = !hasChoices;
  right.hidden = !hasChoices;
  bookComposition.classList.toggle('has-decisions', hasChoices);
  document.querySelector('#swipe-note').textContent = hasChoices
    ? ''
    : (node.next ? labels().continue : labels().end);
  if (!hasChoices) return;
  const leftText = t(node.left.text);
  const rightText = t(node.right.text);
  document.querySelector('#left-decision-text').textContent = leftText;
  document.querySelector('#right-decision-text').textContent = rightText;
  left.setAttribute('aria-label', `${language === 'ru' ? 'Свайп влево или вверх:' : 'Swipe left or up:'} ${leftText}`);
  right.setAttribute('aria-label', `${language === 'ru' ? 'Свайп вправо или вниз:' : 'Swipe right or down:'} ${rightText}`);
}

function renderCurrent(id, announce = false) {
  sceneId = story[id] ? id : 'c01';
  setContent(frontPage, sceneId);
  document.querySelector('#scene-chapter').textContent = t(story[sceneId].chapter);
  document.querySelector('#scene-place').textContent = t(story[sceneId].place);
  document.querySelector('#scene-number').textContent = `${labels().page} · ${String(Object.keys(story).indexOf(sceneId) + 1).padStart(2, '0')}`;
  setDecisionNotes(story[sceneId]);
  document.documentElement.lang = language;
  document.title = `${t(story[sceneId].title) || 'Roots'} · ${language === 'ru' ? 'Приключения Рутса' : 'The Adventures of Roots'}`;
  if (announce) status.textContent = `${t(story[sceneId].title)} — ${t(story[sceneId].text)}`;
  void updateSceneArt(sceneId);
}

function directionFor(dx, dy) {
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

function destinationFor(id, direction) {
  const node = story[id];
  if (node.left && node.right) {
    const side = direction === 'left' || direction === 'up' ? 'left' : 'right';
    return node[side].to;
  }
  return node.next || 'c01';
}

function turnTo(destination, direction, outgoing = frontPage) {
  if (turning || !story[destination]) return;
  turning = true;
  setContent(underPage, destination);
  underPage.classList.add('is-ready');
  underPage.inert = true;
  underPage.setAttribute('aria-hidden', 'false');
  outgoing.style.setProperty('--drag-x', outgoing.style.getPropertyValue('--drag-x') || '0px');
  outgoing.style.setProperty('--drag-y', outgoing.style.getPropertyValue('--drag-y') || '0px');
  outgoing.classList.remove('is-dragging');
  outgoing.classList.add(`slide-${direction}`);
  underPage.classList.add('enter-up');
  const duration = reducedMotion.matches ? 0 : 380;
  window.setTimeout(() => {
    outgoing.className = 'story-page is-under';
    outgoing.inert = true;
    outgoing.tabIndex = -1;
    outgoing.setAttribute('aria-hidden', 'true');
    outgoing.style.removeProperty('transform');
    outgoing.style.removeProperty('--drag-x');
    outgoing.style.removeProperty('--drag-y');
    underPage.className = 'story-page is-front';
    underPage.inert = false;
    underPage.tabIndex = 0;
    underPage.setAttribute('aria-hidden', 'false');
    const previousFront = frontPage;
    frontPage = underPage;
    underPage = previousFront;
    sceneId = destination;
    turning = false;
    frontPage.focus({ preventScroll: true });
    status.textContent = `${t(story[sceneId].title)} — ${t(story[sceneId].text)}`;
    document.querySelector('#scene-chapter').textContent = t(story[sceneId].chapter);
    document.querySelector('#scene-place').textContent = t(story[sceneId].place);
    document.querySelector('#scene-number').textContent = `${labels().page} · ${String(Object.keys(story).indexOf(sceneId) + 1).padStart(2, '0')}`;
    setDecisionNotes(story[sceneId]);
    document.title = `${t(story[sceneId].title) || 'Roots'} · ${language === 'ru' ? 'Приключения Рутса' : 'The Adventures of Roots'}`;
    void updateSceneArt(sceneId);
  }, duration);
}

function completeSwipe(direction, page = frontPage) {
  if (turning || stage.classList.contains('is-entering') || page !== frontPage) return;
  const destination = destinationFor(sceneId, direction);
  if (!story[destination]) return;
  const currentNode = story[sceneId];
  if (currentNode.left && currentNode.right) {
    const choiceId = direction === 'left' || direction === 'up' ? 'left' : 'right';
    recordKeyChoice(sceneId, choiceId);
  }
  history.push(sceneId);
  turnTo(destination, direction, page);
}

function returnPage() {
  if (!history.length || turning) return;
  turnTo(history.pop(), 'down');
}

bookStage.addEventListener('pointerdown', (event) => {
  if (turning || stage.classList.contains('is-entering') || event.target.closest('.book-cover-shadow,.book-spine')) return;
  const page = frontPage;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  activePointer = { id: event.pointerId, page, x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
  dragging = false;
  page.setPointerCapture(event.pointerId);
});
bookStage.addEventListener('pointermove', (event) => {
  if (!activePointer || activePointer.id !== event.pointerId) return;
  const page = activePointer.page;
  activePointer.dx = event.clientX - activePointer.x;
  activePointer.dy = event.clientY - activePointer.y;
  const distance = Math.hypot(activePointer.dx, activePointer.dy);
  if (distance > 6) dragging = true;
  if (!dragging) return;
  page.classList.add('is-dragging');
  page.style.setProperty('--drag-x', `${activePointer.dx}px`);
  page.style.setProperty('--drag-y', `${activePointer.dy}px`);
  page.style.transform = `translate3d(${activePointer.dx}px,${activePointer.dy}px,0)`;
});
function releasePage(event) {
  if (!activePointer || activePointer.id !== event.pointerId) return;
  const { dx, dy, page } = activePointer;
  activePointer = null;
  if (dragging && Math.hypot(dx, dy) >= 48) completeSwipe(directionFor(dx, dy), page);
  else {
    page.classList.remove('is-dragging');
    page.style.transform = '';
    page.style.removeProperty('--drag-x');
    page.style.removeProperty('--drag-y');
  }
  dragging = false;
}
bookStage.addEventListener('pointerup', releasePage);
bookStage.addEventListener('pointercancel', (event) => {
  if (!activePointer || activePointer.id !== event.pointerId) return;
  const page = activePointer.page;
  activePointer = null;
  dragging = false;
  page.classList.remove('is-dragging');
  page.style.transform = '';
  page.style.removeProperty('--drag-x');
  page.style.removeProperty('--drag-y');
});
bookStage.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const direction = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[event.key];
  if (direction) {
    event.preventDefault();
    completeSwipe(direction);
  } else if (event.key === 'Escape' && history.length) {
    event.preventDefault();
    returnPage();
  }
});
window.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key.toLowerCase() === 'l' && !turning) {
    language = language === 'ru' ? 'en' : 'ru';
    renderCurrent(sceneId);
  }
  if (event.key.toLowerCase() === 'r') {
    history = [];
    if (sceneId !== 'c01') turnTo('c01', 'up');
  }
});
window.addEventListener('pointermove', (event) => {
  pointer = { x: event.clientX / window.innerWidth - .5, y: event.clientY / window.innerHeight - .5 };
});
window.addEventListener('resize', resize);
reducedMotion.addEventListener('change', () => {
  cancelAnimationFrame(animationFrame);
  if (!reducedMotion.matches) animationFrame = requestAnimationFrame(paintScene);
  else paintScene(performance.now());
});
renderCurrent(sceneId);
resize();
animationFrame = requestAnimationFrame(paintScene);
