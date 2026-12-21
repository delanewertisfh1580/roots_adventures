import type { ChoiceDirection, ChoiceCondition, GameDefinition, InitialState, KeyChoice, Progress, StoryScene } from '@roots/contracts';
export { applyEffects, buildSceneView, conditionHolds, continueScene, createSession, initialSessionState, isChoiceAvailable, selectChoice } from './session.js';
export type { TransitionResult } from './session.js';

function validateChoiceRules(id: string, choiceId: string, choice: NonNullable<StoryScene['left']>, game: GameDefinition, errors: string[], capabilities: Set<string>): void {
  const initial = game.manifest.initialState ?? {};
  for (const condition of choice.when ?? []) {
    if ('flag' in condition) {
      if (!capabilities.has('puzzle.exploration')) errors.push(`${id}.${choiceId} uses flags without puzzle.exploration`);
      if (!(condition.flag.id in (initial.flags ?? {}))) errors.push(`${id}.${choiceId} references undeclared flag ${condition.flag.id}`);
    } else if ('hasItem' in condition) {
      if (!capabilities.has('rpg.attributes-inventory')) errors.push(`${id}.${choiceId} uses inventory without rpg.attributes-inventory`);
      if (!(initial.items ?? []).includes(condition.hasItem)) errors.push(`${id}.${choiceId} references undeclared item ${condition.hasItem}`);
    } else if ('visited' in condition) {
      if (!capabilities.has('puzzle.exploration')) errors.push(`${id}.${choiceId} uses exploration without puzzle.exploration`);
      if (!game.scenes[condition.visited]) errors.push(`${id}.${choiceId} references unknown visited scene ${condition.visited}`);
    } else {
      if (!capabilities.has('rpg.attributes-inventory')) errors.push(`${id}.${choiceId} uses stats without rpg.attributes-inventory`);
      if (!(condition.stat.id in (initial.stats ?? {}))) errors.push(`${id}.${choiceId} references undeclared stat ${condition.stat.id}`);
    }
  }
  for (const effect of choice.effects ?? []) {
    if ('setFlag' in effect) {
      if (!capabilities.has('puzzle.exploration')) errors.push(`${id}.${choiceId} sets flags without puzzle.exploration`);
      if (!(effect.setFlag.id in (initial.flags ?? {}))) errors.push(`${id}.${choiceId} sets undeclared flag ${effect.setFlag.id}`);
    } else if ('adjustStat' in effect) {
      if (!capabilities.has('rpg.attributes-inventory')) errors.push(`${id}.${choiceId} changes stats without rpg.attributes-inventory`);
      if (!(effect.adjustStat.id in (initial.stats ?? {}))) errors.push(`${id}.${choiceId} changes undeclared stat ${effect.adjustStat.id}`);
    } else {
      const item = 'addItem' in effect ? effect.addItem : effect.removeItem;
      if (!capabilities.has('rpg.attributes-inventory')) errors.push(`${id}.${choiceId} changes inventory without rpg.attributes-inventory`);
      if (!(initial.items ?? []).includes(item)) errors.push(`${id}.${choiceId} references undeclared item ${item}`);
    }
  }
}

export function validateGame(game: GameDefinition): string[] {
  const errors: string[] = [];
  const { manifest, scenes } = game;
  if (!manifest.id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.id)) errors.push('manifest.id must be a kebab-case identifier');
  if (manifest.specVersion !== 1) errors.push(`unsupported specVersion: ${manifest.specVersion}`);
  const supportedCapabilities = new Set(['narrative.branching', 'narrative.checkpoints', 'narrative.key-choice-history', 'narrative.endings', 'localization', 'puzzle.exploration', 'rpg.attributes-inventory']);
  for (const capability of manifest.capabilities ?? []) if (!supportedCapabilities.has(capability)) errors.push(`unknown capability: ${capability}`);
  if (!manifest.locales?.length || !manifest.locales.includes(manifest.fallbackLocale)) errors.push('fallbackLocale must be included in locales');
  for (const field of ['title', 'summary', 'subtitle'] as const) {
    for (const locale of manifest.locales ?? []) if (!manifest[field]?.[locale]) errors.push(`manifest.${field} is missing locale ${locale}`);
  }
  if (!scenes[manifest.entryPoint]) errors.push(`entryPoint does not exist: ${manifest.entryPoint}`);
  if (!manifest.checkpoints?.length) errors.push('at least one checkpoint is required');
  const capabilitySet = new Set(manifest.capabilities ?? []);
  if (!capabilitySet.has('localization')) errors.push('capability localization is required');
  if (manifest.initialState?.stats || manifest.initialState?.items || manifest.initialState?.inventory) {
    if (!capabilitySet.has('rpg.attributes-inventory')) errors.push('initial RPG state requires rpg.attributes-inventory');
  }
  if (manifest.initialState?.flags && !capabilitySet.has('puzzle.exploration')) errors.push('initial flags require puzzle.exploration');
  const state = manifest.initialState ?? {};
  for (const item of state.inventory ?? []) if (!(state.items ?? []).includes(item)) errors.push(`initial inventory contains undeclared item: ${item}`);
  for (const checkpoint of manifest.checkpoints ?? []) {
    if (!scenes[checkpoint]) errors.push(`checkpoint does not exist: ${checkpoint}`);
    else if (!scenes[checkpoint].checkpoint) errors.push(`checkpoint scene is not marked as checkpoint: ${checkpoint}`);
  }
  for (const [id, scene] of Object.entries(scenes)) if (scene.checkpoint && !manifest.checkpoints.includes(id)) errors.push(`checkpoint scene is missing from manifest: ${id}`);
  for (const [id, scene] of Object.entries(scenes)) {
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id)) errors.push(`invalid scene id: ${id}`);
    if (Boolean(scene.left) !== Boolean(scene.right)) errors.push(`${id} must define both left and right choices or neither`);
    if (scene.next && (scene.left || scene.right)) errors.push(`${id} cannot define both next and branching choices`);
    if (scene.endingKind && (scene.next || scene.left || scene.right)) errors.push(`${id} endingKind cannot have outgoing transitions`);
    if ((scene.left || scene.right) && !capabilitySet.has('narrative.branching')) errors.push(`${id} uses choices without narrative.branching`);
    if (scene.checkpoint && !capabilitySet.has('narrative.checkpoints')) errors.push(`${id} uses a checkpoint without narrative.checkpoints`);
    if (scene.keyChoice && !capabilitySet.has('narrative.key-choice-history')) errors.push(`${id} uses keyChoice without narrative.key-choice-history`);
    if (scene.endingKind && !capabilitySet.has('narrative.endings')) errors.push(`${id} uses an ending without narrative.endings`);
    for (const direction of ['left', 'right'] as const) {
      const target = scene[direction]?.to;
      if (target && !scenes[target]) errors.push(`${id}.${direction} points to missing scene: ${target}`);
    }
    if (scene.next && !scenes[scene.next]) errors.push(`${id}.next points to missing scene: ${scene.next}`);
    if (scene.keyChoice && (!scene.left || !scene.right)) errors.push(`${id} is a key choice without both directions`);
    for (const field of ['title', 'text', 'place', 'chapter'] as const) {
      const localized = scene[field];
      if (localized === undefined && (field === 'title' || field === 'text')) errors.push(`${id}.${field} is required`);
      if (localized !== undefined && typeof localized !== 'string') {
        for (const locale of manifest.locales) {
          if (!(localized as Record<string, string>)?.[locale]) errors.push(`${id}.${field} is missing locale ${locale}`);
        }
      }
    }
    for (const direction of ['left', 'right'] as const) {
      const choice = scene[direction];
      if (choice && typeof choice.text !== 'string') {
        for (const locale of manifest.locales) {
          if (!(choice.text as Record<string, string>)?.[locale]) errors.push(`${id}.${direction}.text is missing locale ${locale}`);
        }
      }
      if (choice) validateChoiceRules(id, direction, choice, game, errors, capabilitySet);
    }
    if (!scene.next && !scene.left && !scene.right && !scene.endingKind) errors.push(`${id} has no transition and no endingKind`);
  }
  return errors;
}

export function chooseNextScene(scene: StoryScene, direction?: 'left' | 'right'): string | null {
  if (scene.left || scene.right) {
    if (!direction) return null;
    return scene[direction]?.to ?? null;
  }
  return scene.next ?? null;
}

export function createProgress(gameId: string, specVersion: number, contentVersion: number, checkpoint: string, lastScene: string, state?: Progress['state'], history: KeyChoice[] = []): Progress {
  return {
    gameId, saveVersion: 1, runtimeVersion: 1, specVersion, contentVersion, checkpoint, lastScene,
    state: state ? structuredClone(state) : { flags: {}, stats: {}, inventory: [], visited: [lastScene] },
    history: structuredClone(history),
  };
}

export function isValidProgress(value: unknown, gameId: string, specVersion: number, contentVersion: number, scenes: Record<string, StoryScene>, checkpoints: string[], initialState: InitialState = {}): value is Progress {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<Progress>;
  const state = candidate.state;
  const expectedFlags = Object.keys(initialState.flags ?? {});
  const expectedStats = Object.keys(initialState.stats ?? {});
  const validState = Boolean(state && state.flags && typeof state.flags === 'object' && !Array.isArray(state.flags) && expectedFlags.every((key) => key in state.flags!) && Object.entries(state.flags).every(([key, value]) => key in (initialState.flags ?? {}) && typeof value === typeof initialState.flags?.[key]) && state.stats && typeof state.stats === 'object' && !Array.isArray(state.stats) && expectedStats.every((key) => key in state.stats!) && Object.entries(state.stats).every(([key, value]) => key in (initialState.stats ?? {}) && typeof value === 'number' && Number.isFinite(value)) && Array.isArray(state.inventory) && state.inventory.every((item) => typeof item === 'string' && (initialState.items ?? []).includes(item)) && new Set(state.inventory).size === state.inventory.length && Array.isArray(state.visited) && typeof candidate.lastScene === 'string' && state.visited.includes(candidate.lastScene) && new Set(state.visited).size === state.visited.length && state.visited.every((id) => typeof id === 'string' && scenes[id]));
  const validHistory = Array.isArray(candidate.history) && candidate.history.every((entry) => Boolean(entry && (entry.choiceId === 'left' || entry.choiceId === 'right') && scenes[entry.sceneId]?.keyChoice && scenes[entry.sceneId]?.[entry.choiceId]));
  return candidate.gameId === gameId && candidate.saveVersion === 1 && candidate.runtimeVersion === 1 && candidate.specVersion === specVersion && candidate.contentVersion === contentVersion &&
    typeof candidate.lastScene === 'string' && !!scenes[candidate.lastScene] &&
    typeof candidate.checkpoint === 'string' && checkpoints.includes(candidate.checkpoint) && validState && validHistory;
}

export function appendKeyChoice(history: KeyChoice[], sceneId: string, choiceId: 'left' | 'right', scene: StoryScene): KeyChoice[] {
  if (!scene.keyChoice || !scene[choiceId]) return history;
  return [...history, { sceneId, choiceId }];
}
