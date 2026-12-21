import type { ChoiceCondition, GameDefinition, GameSession, InitialState, KeyChoice, Progress, SceneChoice, StoryScene } from '@roots/contracts';
import { applyEffects, buildSceneView, conditionHolds, continueScene, createSession, findSceneOption, initialSessionState, isChoiceAvailable, sceneOptions, selectChoice } from './session.js';
export type { TransitionResult } from './session.js';
export { applyEffects, buildSceneView, conditionHolds, continueScene, createSession, findSceneOption, initialSessionState, isChoiceAvailable, sceneOptions, selectChoice };
export type { SceneOption } from './session.js';

export const SUPPORTED_CAPABILITIES = [
  'narrative.branching',
  'narrative.checkpoints',
  'narrative.key-choice-history',
  'narrative.endings',
  'narrative.multi-choice',
  'narrative.state-variants',
  'localization',
  'puzzle.exploration',
  'rpg.attributes-inventory',
  'presentation.skins',
] as const;

function validateCondition(label: string, condition: ChoiceCondition, game: GameDefinition, errors: string[], capabilities: Set<string>): void {
  const initial = game.manifest.initialState ?? {};
  if ('flag' in condition) {
    if (!capabilities.has('puzzle.exploration')) errors.push(`${label} uses flags without puzzle.exploration`);
    if (!(condition.flag.id in (initial.flags ?? {}))) errors.push(`${label} references undeclared flag ${condition.flag.id}`);
  } else if ('hasItem' in condition) {
    if (!capabilities.has('rpg.attributes-inventory')) errors.push(`${label} uses inventory without rpg.attributes-inventory`);
    if (!(initial.items ?? []).includes(condition.hasItem)) errors.push(`${label} references undeclared item ${condition.hasItem}`);
  } else if ('visited' in condition) {
    if (!capabilities.has('puzzle.exploration')) errors.push(`${label} uses exploration without puzzle.exploration`);
    if (!game.scenes[condition.visited]) errors.push(`${label} references unknown visited scene ${condition.visited}`);
  } else {
    if (!capabilities.has('rpg.attributes-inventory')) errors.push(`${label} uses stats without rpg.attributes-inventory`);
    if (!(condition.stat.id in (initial.stats ?? {}))) errors.push(`${label} references undeclared stat ${condition.stat.id}`);
  }
}

function validateChoiceRules(label: string, choice: SceneChoice, game: GameDefinition, errors: string[], capabilities: Set<string>): void {
  const initial = game.manifest.initialState ?? {};
  for (const condition of choice.when ?? []) validateCondition(`${label}.when`, condition, game, errors, capabilities);
  for (const effect of choice.effects ?? []) {
    if ('setFlag' in effect) {
      if (!capabilities.has('puzzle.exploration')) errors.push(`${label} sets flags without puzzle.exploration`);
      if (!(effect.setFlag.id in (initial.flags ?? {}))) errors.push(`${label} sets undeclared flag ${effect.setFlag.id}`);
    } else if ('adjustStat' in effect) {
      if (!capabilities.has('rpg.attributes-inventory')) errors.push(`${label} changes stats without rpg.attributes-inventory`);
      if (!(effect.adjustStat.id in (initial.stats ?? {}))) errors.push(`${label} changes undeclared stat ${effect.adjustStat.id}`);
    } else {
      const item = 'addItem' in effect ? effect.addItem : effect.removeItem;
      if (!capabilities.has('rpg.attributes-inventory')) errors.push(`${label} changes inventory without rpg.attributes-inventory`);
      if (!(initial.items ?? []).includes(item)) errors.push(`${label} references undeclared item ${item}`);
    }
  }
}

function validateLocalized(id: string, field: string, value: unknown, game: GameDefinition, errors: string[], required = false): void {
  if (value === undefined) {
    if (required) errors.push(`${id}.${field} is required`);
    return;
  }
  if (typeof value === 'string') return;
  for (const locale of game.manifest.locales ?? []) {
    if (!(value as Record<string, string>)?.[locale]) errors.push(`${id}.${field} is missing locale ${locale}`);
  }
}

export function validateGame(game: GameDefinition): string[] {
  const errors: string[] = [];
  const { manifest, scenes } = game;
  if (!manifest.id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.id)) errors.push('manifest.id must be a kebab-case identifier');
  if (manifest.specVersion !== 1) errors.push(`unsupported specVersion: ${manifest.specVersion}`);
  const supportedCapabilities = new Set<string>(SUPPORTED_CAPABILITIES);
  for (const capability of manifest.capabilities ?? []) if (!supportedCapabilities.has(capability)) errors.push(`unknown capability: ${capability}`);
  if (!manifest.locales?.length || !manifest.locales.includes(manifest.fallbackLocale)) errors.push('fallbackLocale must be included in locales');
  for (const field of ['title', 'summary', 'subtitle'] as const) {
    for (const locale of manifest.locales ?? []) if (!manifest[field]?.[locale]) errors.push(`manifest.${field} is missing locale ${locale}`);
  }
  for (const field of ['ledgerLabel', 'genre'] as const) {
    const value = manifest[field];
    if (value === undefined) continue;
    if (typeof value === 'string') { errors.push(`manifest.${field} must be localized for every locale`); continue; }
    for (const locale of manifest.locales ?? []) if (!value?.[locale]) errors.push(`manifest.${field} is missing locale ${locale}`);
  }
  if (manifest.skin !== undefined) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.skin)) errors.push('manifest.skin must be a kebab-case identifier');
    else if (!capabilitySetOf(manifest).has('presentation.skins')) errors.push('manifest.skin requires presentation.skins');
  }
  if (!scenes[manifest.entryPoint]) errors.push(`entryPoint does not exist: ${manifest.entryPoint}`);
  if (!manifest.checkpoints?.length) errors.push('at least one checkpoint is required');
  const capabilitySet = capabilitySetOf(manifest);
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
    const hasMultiChoice = Boolean(scene.choices?.length);
    const hasLegacyBranches = Boolean(scene.left || scene.right);
    if (hasMultiChoice && hasLegacyBranches) errors.push(`${id} must use either left/right or choices, not both`);
    if (scene.next && (hasLegacyBranches || hasMultiChoice)) errors.push(`${id} cannot define both next and branching choices`);
    if (scene.endingKind && (scene.next || hasLegacyBranches || hasMultiChoice)) errors.push(`${id} endingKind cannot have outgoing transitions`);
    if ((hasLegacyBranches || hasMultiChoice) && !capabilitySet.has('narrative.branching')) errors.push(`${id} uses choices without narrative.branching`);
    if (scene.checkpoint && !capabilitySet.has('narrative.checkpoints')) errors.push(`${id} uses a checkpoint without narrative.checkpoints`);
    if (scene.keyChoice && !capabilitySet.has('narrative.key-choice-history')) errors.push(`${id} uses keyChoice without narrative.key-choice-history`);
    if (scene.endingKind && !capabilitySet.has('narrative.endings')) errors.push(`${id} uses an ending without narrative.endings`);
    for (const field of ['title', 'text', 'place', 'chapter', 'endingLabel', 'objective'] as const) validateLocalized(id, field, scene[field], game, errors, field === 'title' || field === 'text');

    for (const direction of ['left', 'right'] as const) {
      const choice = scene[direction];
      if (!choice) continue;
      validateLocalized(id, `${direction}.text`, choice.text, game, errors, true);
      validateLocalized(id, `${direction}.hint`, choice.hint, game, errors, false);
      validateChoiceRules(`${id}.${direction}`, choice, game, errors, capabilitySet);
      if (choice.to && !scenes[choice.to]) errors.push(`${id}.${direction} points to missing scene: ${choice.to}`);
    }

    if (scene.choices !== undefined) {
      if (!capabilitySet.has('narrative.multi-choice')) errors.push(`${id} uses choices without narrative.multi-choice`);
      if (!Array.isArray(scene.choices) || scene.choices.length < 2 || scene.choices.length > 4) errors.push(`${id}.choices must contain 2 to 4 options`);
      const seen = new Set<string>();
      for (const [index, choice] of (scene.choices ?? []).entries()) {
        const label = `${id}.choices[${index}]`;
        if (!choice.id) errors.push(`${label} requires an id`);
        else if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(choice.id)) errors.push(`${label}.id must be a slug`);
        else if (seen.has(choice.id)) errors.push(`${label}.id duplicates ${choice.id}`);
        else seen.add(choice.id);
        validateLocalized(id, `choices[${index}].text`, choice.text, game, errors, true);
        validateLocalized(id, `choices[${index}].hint`, choice.hint, game, errors, false);
        validateChoiceRules(label, choice, game, errors, capabilitySet);
        if (choice.to && !scenes[choice.to]) errors.push(`${label} points to missing scene: ${choice.to}`);
      }
    }

    if (scene.variants !== undefined) {
      if (!capabilitySet.has('narrative.state-variants')) errors.push(`${id} uses variants without narrative.state-variants`);
      if (!Array.isArray(scene.variants) || !scene.variants.length) errors.push(`${id}.variants must contain at least one variant`);
      const seen = new Set<string>();
      for (const [index, variant] of (scene.variants ?? []).entries()) {
        const label = `${id}.variants[${index}]`;
        if (!Array.isArray(variant.when) || !variant.when.length) errors.push(`${label}.when must contain at least one condition`);
        for (const condition of variant.when ?? []) validateCondition(`${label}.when`, condition, game, errors, capabilitySet);
        const signature = JSON.stringify(variant.when ?? []);
        if (seen.has(signature)) errors.push(`${label}.when duplicates another variant, the second one is unreachable`);
        else seen.add(signature);
        for (const field of ['title', 'text', 'place'] as const) validateLocalized(id, `variants[${index}].${field}`, variant[field], game, errors, false);
      }
    }

    const optionCount = sceneOptions(scene).length;
    if (scene.keyChoice && optionCount < 2) errors.push(`${id} is a key choice without at least two options`);
    if (scene.keyChoice && !capabilitySet.has('narrative.key-choice-history')) errors.push(`${id} is a keyChoice without narrative.key-choice-history`);
    if (!scene.next && !hasLegacyBranches && !hasMultiChoice && !scene.endingKind) errors.push(`${id} has no transition and no endingKind`);
    if (scene.next && !scenes[scene.next]) errors.push(`${id}.next points to missing scene: ${scene.next}`);
  }
  return errors;
}

function capabilitySetOf(manifest: GameDefinition['manifest']): Set<string> {
  return new Set(manifest.capabilities ?? []);
}

export function chooseNextScene(scene: StoryScene, choiceId?: string): string | null {
  if (scene.choices?.length) {
    if (!choiceId) return null;
    return findSceneOption(scene, choiceId)?.choice.to ?? null;
  }
  if (scene.left || scene.right) {
    if (!choiceId) return null;
    return findSceneOption(scene, choiceId)?.choice.to ?? null;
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
  const validHistory = Array.isArray(candidate.history) && candidate.history.every((entry) => Boolean(entry && typeof entry.choiceId === 'string' && scenes[entry.sceneId]?.keyChoice && findSceneOption(scenes[entry.sceneId]!, entry.choiceId)));
  return candidate.gameId === gameId && candidate.saveVersion === 1 && candidate.runtimeVersion === 1 && candidate.specVersion === specVersion && candidate.contentVersion === contentVersion &&
    typeof candidate.lastScene === 'string' && !!scenes[candidate.lastScene] &&
    typeof candidate.checkpoint === 'string' && checkpoints.includes(candidate.checkpoint) && validState && validHistory;
}

export function appendKeyChoice(history: KeyChoice[], sceneId: string, choiceId: string, scene: StoryScene): KeyChoice[] {
  if (!scene.keyChoice || !findSceneOption(scene, choiceId)) return history;
  return [...history, { sceneId, choiceId }];
}
