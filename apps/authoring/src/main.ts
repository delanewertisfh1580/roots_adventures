import './style.css';

type Choice = { id?: string; text: Record<string, string>; to: string };
type Scene = {
  title: Record<string, string>; text: Record<string, string>; chapter?: Record<string, string>;
  place?: Record<string, string>; imageAsset?: string; checkpoint?: boolean; keyChoice?: boolean;
  left?: Choice; right?: Choice; choices?: Choice[]; variants?: unknown[]; musicTheme?: string;
  next?: string; endingKind?: string;
};
type Game = { manifest: any; content: Record<string, Record<string, Scene>>; gameRoot: string };
const app = document.querySelector<HTMLDivElement>('#app')!;
const svgNS = 'http://www.w3.org/2000/svg';
let state: Game | null = null;
let gameChoices: Array<{ id: string; title: Record<string, string>; error?: string }> = [];
let selectedScene = '';
let errorLines: string[] = [];

const request = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(url, init);
  const result = await response.json();
  if (!response.ok) throw new Error(result.errors?.join('\n') || result.error || response.statusText);
  return result as T;
};
const scenes = () => state ? Object.assign({}, ...Object.values(state.content)) as Record<string, Scene> : {};
const fillLocalized = (target: Record<string, string> | undefined, locale: string, value: string) => ({ ...(target || {}), [locale]: value });
const focusGraphNode = (id: string) => requestAnimationFrame(() => document.querySelector<SVGGElement>(`.graph-node[data-scene-id="${CSS.escape(id)}"]`)?.focus());
const selectScene = (id: string) => { selectedScene = id; render(); focusGraphNode(id); };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
function localizedField(label: string, locale: 'ru' | 'en', value: string, multiline = false, onInput: (value: string) => void) {
  const wrapper = el('label', 'field');
  wrapper.append(el('span', 'field-label', `${label} · ${locale.toUpperCase()}`));
  const input = multiline ? el('textarea') : el('input');
  if (input instanceof HTMLTextAreaElement) input.rows = 5;
  else input.type = 'text';
  input.value = value || '';
  input.addEventListener('input', () => onInput(input.value));
  wrapper.append(input);
  return wrapper;
}
function renderGraph() {
  if (!state) return el('div');
  const graph = el('div', 'graph-viewport');
  const svg = document.createElementNS(svgNS, 'svg');
  svg.classList.add('graph');
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', 'Interactive scene graph. Tab to a scene and press Enter to edit it.');
  const ids = Object.keys(scenes());
  const columns = 10;
  const cellW = 190;
  const cellH = 112;
  const positions = new Map(ids.map((id, index) => [id, { x: 36 + (index % columns) * cellW, y: 36 + Math.floor(index / columns) * cellH }]));
  svg.setAttribute('viewBox', `0 0 ${columns * cellW} ${Math.ceil(ids.length / columns) * cellH + 40}`);

  for (const [id, scene] of Object.entries(scenes())) {
    const from = positions.get(id)!;
    for (const target of [...(scene.choices ?? []).map((choice) => choice.to), scene.next, scene.left?.to, scene.right?.to].filter((value): value is string => Boolean(value))) {
      const to = positions.get(target);
      if (!to) continue;
      const line = document.createElementNS(svgNS, 'path');
      line.setAttribute('d', `M ${from.x + 116} ${from.y + 24} C ${from.x + 145} ${from.y + 24}, ${to.x - 20} ${to.y + 24}, ${to.x} ${to.y + 24}`);
      line.classList.add('edge');
      svg.append(line);
    }
  }
  for (const id of ids) {
    const scene = scenes()[id];
    const point = positions.get(id)!;
    const group = document.createElementNS(svgNS, 'g');
    group.classList.add('graph-node');
    if (id === selectedScene) group.classList.add('is-selected');
    if (scene.checkpoint) group.classList.add('is-checkpoint');
    if (scene.keyChoice) group.classList.add('is-key-choice');
    group.setAttribute('transform', `translate(${point.x} ${point.y})`);
    group.dataset.sceneId = id;
    group.setAttribute('tabindex', '0');
    group.setAttribute('role', 'button');
    group.setAttribute('aria-label', `${id}: ${scene.title?.en || scene.title?.ru || ''}${scene.checkpoint ? ', checkpoint' : ''}${scene.keyChoice ? ', key choice' : ''}`);
    const rect = document.createElementNS(svgNS, 'rect');
    rect.setAttribute('width', '126'); rect.setAttribute('height', '48'); rect.setAttribute('rx', '8');
    const code = document.createElementNS(svgNS, 'text');
    code.setAttribute('x', '10'); code.setAttribute('y', '19'); code.textContent = id;
    const title = document.createElementNS(svgNS, 'text');
    title.setAttribute('x', '10'); title.setAttribute('y', '36'); title.textContent = (scene.title?.en || scene.title?.ru || 'Untitled').slice(0, 17);
    group.append(rect, code, title);
    group.addEventListener('click', () => selectScene(id));
    group.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectScene(id); } });
    svg.append(group);
  }
  graph.append(svg);
  return graph;
}
function renderChoice(direction: 'left' | 'right', scene: Scene) {
  const panel = el('section', 'choice-editor');
  panel.append(el('h3', '', direction === 'left' ? 'Choice · left / up' : 'Choice · right / down'));
  const choice = scene[direction];
  const toggle = el('button', 'text-button', choice ? 'Remove choice' : 'Add choice');
  toggle.type = 'button';
  toggle.addEventListener('click', () => {
    if (scene[direction]) delete scene[direction];
    else scene[direction] = { to: state!.manifest.entryPoint, text: { ru: '', en: '' } };
    if (!scene.left || !scene.right) scene.keyChoice = false;
    render();
  });
  panel.append(toggle);
  if (!choice) return panel;
  for (const locale of ['ru', 'en'] as const) panel.append(localizedField('Choice label', locale, choice.text?.[locale] || '', false, (value) => { choice.text = fillLocalized(choice.text, locale, value); }));
  const targetLabel = el('label', 'field');
  targetLabel.append(el('span', 'field-label', 'Target scene'));
  const select = el('select');
  for (const id of Object.keys(scenes())) {
    const option = el('option', '', `${id} · ${scenes()[id].title?.en || scenes()[id].title?.ru || ''}`);
    option.value = id; option.selected = id === choice.to; select.append(option);
  }
  select.addEventListener('change', () => { choice.to = select.value; renderGraphOnly(); });
  targetLabel.append(select); panel.append(targetLabel);
  return panel;
}
function renderMultiChoice(scene: Scene) {
  const panel = el('section', 'choice-editor');
  panel.append(el('h3', '', 'Multi-choice options (2–4)'));
  const options = scene.choices;
  if (!options) {
    const enable = el('button', 'text-button', 'Create options from current branches');
    enable.type = 'button';
    enable.disabled = !(scene.left && scene.right);
    enable.addEventListener('click', () => {
      if (!scene.left || !scene.right) return;
      const targets = [scene.left.to, scene.right.to];
      const labels = [scene.left.text, scene.right.text];
      scene.choices = targets.map((to, index) => ({ id: `option-${index + 1}`, to, text: { ...labels[index] } }));
      delete scene.left;
      delete scene.right;
      render();
    });
    panel.append(enable, el('p', 'field-note', 'Variant overrides (state-dependent text) are preserved on save but are not editable here yet.'));
    return panel;
  }
  options.forEach((choice, index) => {
    const row = el('div', 'option-row');
    row.append(el('span', 'field-label', `#${index + 1} · ${choice.id ?? 'missing id'}`));
    for (const locale of ['ru', 'en'] as const) {
      row.append(localizedField('Option label', locale, choice.text?.[locale] || '', false, (value) => {
        choice.text = fillLocalized(choice.text, locale, value);
      }));
    }
    const targetLabel = el('label', 'field');
    targetLabel.append(el('span', 'field-label', 'Target scene'));
    const select = el('select');
    for (const id of Object.keys(scenes())) {
      const option = el('option', '', `${id} · ${scenes()[id].title?.en || scenes()[id].title?.ru || ''}`);
      option.value = id;
      option.selected = id === choice.to;
      select.append(option);
    }
    select.addEventListener('change', () => { choice.to = select.value; renderGraphOnly(); });
    targetLabel.append(select);
    row.append(targetLabel);
    if (options.length > 2) {
      const remove = el('button', 'text-button', 'Remove option');
      remove.type = 'button';
      remove.addEventListener('click', () => {
        scene.choices = options.filter((entry) => entry !== choice);
        if ((scene.choices?.length ?? 0) < 2) scene.keyChoice = false;
        render();
      });
      row.append(remove);
    }
    panel.append(row);
  });
  if (options.length < 4) {
    const add = el('button', 'secondary-button', '+ Add option');
    add.type = 'button';
    add.addEventListener('click', () => {
      const taken = new Set(options.map((choice) => choice.id));
      let index = options.length + 1;
      while (taken.has(`option-${index}`)) index += 1;
      options.push({ id: `option-${index}`, text: { ru: '', en: '' }, to: state!.manifest.entryPoint });
      render();
    });
    panel.append(add);
  }
  panel.append(el('p', 'field-note', 'Variant overrides (state-dependent text) are preserved on save but are not editable here yet.'));
  return panel;
}
function renderGraphOnly() {
  const host = document.querySelector('.graph-host');
  if (host) host.replaceChildren(renderGraph());
}
function renameScene(oldId: string, newId: string) {
  if (!state || !newId || newId === oldId || scenes()[newId]) return;
  const all = scenes();
  const updated = Object.fromEntries(Object.entries(all).map(([id, scene]) => [id === oldId ? newId : id, scene]));
  for (const scene of Object.values(updated)) {
    if (scene.next === oldId) scene.next = newId;
    if (scene.left?.to === oldId) scene.left.to = newId;
    if (scene.right?.to === oldId) scene.right.to = newId;
    for (const choice of scene.choices ?? []) if (choice.to === oldId) choice.to = newId;
  }
  state.manifest.entryPoint = state.manifest.entryPoint === oldId ? newId : state.manifest.entryPoint;
  state.manifest.checkpoints = state.manifest.checkpoints.map((id: string) => id === oldId ? newId : id);
  const first = state.manifest.content[0];
  state.content[first] = updated;
  selectedScene = newId;
  render();
  focusGraphNode(newId);
}
function editorPanel() {
  if (!state) return el('div');
  const all = scenes();
  const scene = all[selectedScene];
  const panel = el('section', 'inspector');
  if (!scene) { panel.append(el('p', '', 'Select a scene from the graph to edit it.')); return panel; }
  const title = el('div', 'panel-heading');
  title.append(el('span', 'eyebrow', 'SCENE EDITOR'), el('h2', '', scene.title?.en || scene.title?.ru || selectedScene));
  panel.append(title);
  const idRow = el('div', 'id-row');
  const idInput = el('input', 'scene-id'); idInput.value = selectedScene; idInput.setAttribute('aria-label', 'Scene ID');
  const rename = el('button', 'secondary-button', 'Rename ID'); rename.type = 'button';
  rename.addEventListener('click', () => renameScene(selectedScene, idInput.value.trim()));
  idRow.append(idInput, rename); panel.append(idRow);
  for (const locale of ['ru', 'en'] as const) panel.append(localizedField('Title', locale, scene.title?.[locale] || '', false, (value) => { scene.title = fillLocalized(scene.title, locale, value); title.querySelector('h2')!.textContent = scene.title.en || scene.title.ru; }));
  for (const locale of ['ru', 'en'] as const) panel.append(localizedField('Scene text', locale, scene.text?.[locale] || '', true, (value) => { scene.text = fillLocalized(scene.text, locale, value); }));
  for (const field of ['chapter', 'place'] as const) {
    const toggle = el('button', 'text-button', `${scene[field] ? 'Remove' : 'Add'} ${field}`); toggle.type = 'button';
    toggle.addEventListener('click', () => { if (scene[field]) delete scene[field]; else scene[field] = { ru: '', en: '' }; render(); });
    panel.append(toggle);
    if (scene[field]) for (const locale of ['ru', 'en'] as const) panel.append(localizedField(field, locale, scene[field]?.[locale] || '', false, (value) => { scene[field] = fillLocalized(scene[field], locale, value); }));
  }
  const checkpoint = el('label', 'check-row');
  const checkpointInput = el('input'); checkpointInput.type = 'checkbox'; checkpointInput.checked = Boolean(scene.checkpoint);
  checkpointInput.addEventListener('change', () => {
    scene.checkpoint = checkpointInput.checked;
    state!.manifest.checkpoints = checkpointInput.checked ? [...new Set([...state!.manifest.checkpoints, selectedScene])] : state!.manifest.checkpoints.filter((id: string) => id !== selectedScene);
    renderGraphOnly();
  });
  checkpoint.append(checkpointInput, el('span', '', 'Checkpoint')); panel.append(checkpoint);
  const keyChoice = el('label', 'check-row');
  const keyInput = el('input'); keyInput.type = 'checkbox'; keyInput.checked = Boolean(scene.keyChoice); keyInput.disabled = !((scene.left && scene.right) || (scene.choices && scene.choices.length >= 2));
  keyInput.addEventListener('change', () => { scene.keyChoice = keyInput.checked; renderGraphOnly(); });
  keyChoice.append(keyInput, el('span', '', 'Record this decision in the play history')); panel.append(keyChoice);
  panel.append(renderChoice('left', scene), renderChoice('right', scene), renderMultiChoice(scene));
  const nextPanel = el('section', 'choice-editor'); nextPanel.append(el('h3', '', 'Continue to scene (optional)'));
  const next = el('select');
  const none = el('option', '', 'No direct continuation'); none.value = ''; next.append(none);
  for (const id of Object.keys(all)) { const option = el('option', '', `${id} · ${all[id].title?.en || all[id].title?.ru || ''}`); option.value = id; option.selected = scene.next === id; next.append(option); }
  next.addEventListener('change', () => { if (next.value) scene.next = next.value; else delete scene.next; renderGraphOnly(); });
  nextPanel.append(next); panel.append(nextPanel);
  const ending = el('label', 'field');
  ending.append(el('span', 'field-label', 'Ending kind'));
  const endingSelect = el('select');
  for (const [value, label] of [['', 'Not an ending'], ['alternative', 'Alternative ending'], ['open', 'Open ending'], ['main', 'Main ending']]) {
    const option = el('option', '', label); option.value = value; option.selected = scene.endingKind === value; endingSelect.append(option);
  }
  endingSelect.addEventListener('change', () => { if (endingSelect.value) scene.endingKind = endingSelect.value; else delete scene.endingKind; renderGraphOnly(); });
  ending.append(endingSelect); panel.append(ending);
  const image = el('label', 'field'); image.append(el('span', 'field-label', 'Scene illustration'));
  const imageSelect = el('select');
  const noImage = el('option', '', 'No scene-specific image'); noImage.value = ''; imageSelect.append(noImage);
  for (const asset of state.manifest.assets) {
    if (!asset.mediaType.startsWith('image/')) continue;
    const option = el('option', '', asset.id); option.value = asset.id; option.selected = scene.imageAsset === asset.id; imageSelect.append(option);
  }
  imageSelect.addEventListener('change', () => { if (imageSelect.value) scene.imageAsset = imageSelect.value; else delete scene.imageAsset; });
  image.append(imageSelect); panel.append(image);
  const entry = el('button', 'secondary-button', state.manifest.entryPoint === selectedScene ? 'This is the entry scene' : 'Set as entry scene');
  entry.type = 'button'; entry.disabled = state.manifest.entryPoint === selectedScene;
  entry.addEventListener('click', () => { state!.manifest.entryPoint = selectedScene; render(); }); panel.append(entry);
  return panel;
}
function render() {
  if (!state) return;
  app.replaceChildren();
  const header = el('header', 'topbar');
  const brand = el('div', 'brand'); brand.append(el('span', 'brand-mark', 'R'), el('div', '', 'Roots · Authoring Workbench'));
  const actions = el('div', 'toolbar');
  const add = el('button', 'secondary-button', '+ New scene'); add.type = 'button';
  add.addEventListener('click', () => {
    const all = scenes(); let index = Object.keys(all).length + 1; let id = `new-scene-${index}`; while (all[id]) id = `new-scene-${++index}`;
    all[id] = { title: { ru: 'Новая сцена', en: 'New scene' }, text: { ru: '', en: '' } };
    state!.content[state!.manifest.content[0]] = all; selectedScene = id; render(); focusGraphNode(id);
  });
  const save = el('button', 'primary-button', 'Validate & save'); save.type = 'button';
  save.addEventListener('click', async () => {
    save.disabled = true; save.textContent = 'Checking…';
    try {
      const merged = scenes();
      const content = { ...state!.content, [state!.manifest.content[0]]: merged };
      await request(`/api/games/${encodeURIComponent(state!.manifest.id)}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ manifest: state!.manifest, content }) });
      state!.content = content; errorLines = []; showMessage('Saved and validated. The player preview uses the same YAML source.', false);
      renderGraphOnly();
    } catch (error) { errorLines = [error instanceof Error ? error.message : String(error)]; showMessage(errorLines.join('\n'), true); }
    finally { save.disabled = false; save.textContent = 'Validate & save'; }
  });
  const preview = el('button', 'secondary-button', 'Runtime preview'); preview.type = 'button';
  preview.addEventListener('click', () => { document.querySelector('.workspace')?.classList.toggle('show-preview'); });
  actions.append(add, save, preview); header.append(brand, actions); app.append(header);
  const meta = el('div', 'metadata-bar');
  const gameSelect = el('select'); gameSelect.setAttribute('aria-label', 'Game package');
  for (const game of gameChoices) {
    const option = el('option', '', `${game.title.en || game.title.ru || game.id} · ${game.id}${game.error ? ' · invalid package' : ''}`);
    option.value = game.id; option.selected = game.id === state.manifest.id; gameSelect.append(option);
  }
  gameSelect.addEventListener('change', () => { void loadGame(gameSelect.value); });
  meta.append(gameSelect, el('span', 'metadata-pill', `Spec v${state.manifest.specVersion}`), el('span', 'metadata-pill', `${Object.keys(scenes()).length} scenes`));
  const entryLabel = el('span', 'metadata-pill', `Entry · ${state.manifest.entryPoint}`); meta.append(entryLabel); app.append(meta);
  const workspace = el('main', 'workspace');
  const graphArea = el('section', 'graph-area');
  const graphHeading = el('div', 'section-heading'); graphHeading.append(el('h2', '', 'Story graph'), el('p', '', 'Choose a node to edit. Blue nodes are checkpoints; gold nodes are key decisions.'));
  graphArea.append(graphHeading);
  const graphHost = el('div', 'graph-host'); graphHost.append(renderGraph()); graphArea.append(graphHost);
  const errors = el('pre', `validation ${errorLines.length ? 'has-errors' : ''}`, errorLines.join('\n') || 'Ready · save runs the package schemas and graph checks before writing.');
  errors.id = 'validation-message';
  errors.setAttribute('role', errorLines.length ? 'alert' : 'status');
  errors.setAttribute('aria-live', errorLines.length ? 'assertive' : 'polite');
  graphArea.append(errors);
  workspace.append(graphArea, editorPanel());
  const previewPanel = el('div', 'preview-panel');
  const iframe = el('iframe', 'preview-frame') as HTMLIFrameElement; iframe.src = '/preview/'; iframe.title = 'Player runtime preview'; iframe.loading = 'lazy';
  const closePreview = el('button', 'primary-button preview-close', 'Close preview'); closePreview.type = 'button';
  closePreview.addEventListener('click', () => workspace.classList.remove('show-preview'));
  previewPanel.append(iframe, closePreview); workspace.append(previewPanel);
  app.append(workspace);
}
function showMessage(message: string, isError: boolean) {
  const output = document.querySelector<HTMLPreElement>('#validation-message');
  if (output) {
    output.textContent = message;
    output.classList.toggle('has-errors', isError);
    output.setAttribute('role', isError ? 'alert' : 'status');
    output.setAttribute('aria-live', isError ? 'assertive' : 'polite');
  }
}
async function loadGame(id: string) {
  showMessage('Loading game files…', false);
  try {
    state = await request<Game>(`/api/games/${encodeURIComponent(id)}`);
    selectedScene = state.manifest.entryPoint;
    errorLines = [];
    render();
  } catch (error) { showMessage(error instanceof Error ? error.message : String(error), true); }
}
async function start() {
  app.append(el('div', 'loading-state', 'Loading workspace games…'));
  try {
    gameChoices = await request<Array<{ id: string; title: Record<string, string>; error?: string }>>('/api/games');
    if (!gameChoices.length) throw new Error('No game.yaml packages found in games/.');
    const firstValid = gameChoices.find((game) => !game.error);
    if (!firstValid) throw new Error(gameChoices.map((game) => game.error).join('\n'));
    await loadGame(firstValid.id);
  } catch (error) { app.replaceChildren(el('pre', 'validation has-errors', error instanceof Error ? error.message : String(error))); }
}
void start();
