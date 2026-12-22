import type {
  ChoiceCondition,
  ChoiceDirection,
  GameDefinition,
  GameSession,
  InitialState,
  SceneChoice,
  SceneVariant,
  SessionState,
  StateEffect,
  StoryScene,
} from '@roots/contracts';

export type TransitionResult =
  | { ok: true; session: GameSession }
  | { ok: false; reason: 'no-scene' | 'no-transition' | 'unavailable-choice' | 'completed' };

/** One selectable option of a scene, independent of how the content declared it. */
export interface SceneOption {
  id: string;
  direction?: ChoiceDirection;
  choice: SceneChoice;
}

export function initialSessionState(initial: InitialState = {}, entryPoint: string): SessionState {
  return {
    flags: { ...(initial.flags ?? {}) },
    stats: { ...(initial.stats ?? {}) },
    inventory: [...(initial.inventory ?? [])],
    visited: [entryPoint],
  };
}

export function createSession(game: GameDefinition, sessionId: string, entryScene = game.manifest.entryPoint): GameSession {
  if (!game.scenes[entryScene]) throw new Error(`Unknown entry scene: ${entryScene}`);
  const checkpoint = game.manifest.checkpoints.includes(entryScene) ? entryScene : game.manifest.checkpoints[0];
  return {
    sessionId,
    gameId: game.manifest.id,
    specVersion: game.manifest.specVersion,
    contentVersion: game.manifest.contentVersion,
    sceneId: entryScene,
    checkpoint,
    state: initialSessionState(game.manifest.initialState, entryScene),
    history: [],
    status: 'active',
  };
}

/**
 * Normalises the two supported content shapes into one option list.
 * Legacy scenes expose `left`/`right`; new scenes expose `choices` with stable ids.
 */
export function sceneOptions(scene: StoryScene): SceneOption[] {
  if (scene.choices?.length) {
    return scene.choices.map((choice, index) => ({ id: choice.id ?? `option-${index + 1}`, choice }));
  }
  const options: SceneOption[] = [];
  if (scene.left) options.push({ id: 'left', direction: 'left', choice: scene.left });
  if (scene.right) options.push({ id: 'right', direction: 'right', choice: scene.right });
  return options;
}

export function findSceneOption(scene: StoryScene, choiceId: string): SceneOption | null {
  return sceneOptions(scene).find((option) => option.id === choiceId) ?? null;
}

export function conditionHolds(condition: ChoiceCondition, state: SessionState): boolean {
  if ('flag' in condition) return state.flags[condition.flag.id] === condition.flag.equals;
  if ('hasItem' in condition) return state.inventory.includes(condition.hasItem);
  if ('visited' in condition) return state.visited.includes(condition.visited);
  const { id, op, value } = condition.stat;
  const current = state.stats[id];
  if (current === undefined) return false;
  if (op === 'eq') return current === value;
  if (op === 'gte') return current >= value;
  return current <= value;
}

export function isChoiceAvailable(choice: SceneChoice, state: SessionState): boolean {
  return (choice.when ?? []).every((condition) => conditionHolds(condition, state));
}

export function applyEffects(state: SessionState, effects: StateEffect[] = []): SessionState {
  const next: SessionState = structuredClone(state);
  for (const effect of effects) {
    if ('setFlag' in effect) next.flags[effect.setFlag.id] = effect.setFlag.value;
    else if ('adjustStat' in effect) next.stats[effect.adjustStat.id] = (next.stats[effect.adjustStat.id] ?? 0) + effect.adjustStat.by;
    else if ('addItem' in effect && !next.inventory.includes(effect.addItem)) next.inventory.push(effect.addItem);
    else if ('removeItem' in effect) next.inventory = next.inventory.filter((item) => item !== effect.removeItem);
  }
  return next;
}

/** First variant whose conditions all hold wins; the scene itself stays the fallback. */
export function resolveSceneVariant(scene: StoryScene, state?: SessionState): SceneVariant | null {
  if (!state || !scene.variants?.length) return null;
  for (const variant of scene.variants) {
    if ((variant.when ?? []).every((condition) => conditionHolds(condition, state))) return variant;
  }
  return null;
}

function commitTransition(game: GameDefinition, session: GameSession, scene: StoryScene, target: string, effects: StateEffect[] = [], choiceId?: string): TransitionResult {
  const state = applyEffects(session.state, effects);
  if (!state.visited.includes(session.sceneId)) state.visited.push(session.sceneId);
  if (!state.visited.includes(target)) state.visited.push(target);
  const history = choiceId && scene.keyChoice ? [...session.history, { sceneId: session.sceneId, choiceId }] : session.history;
  const targetScene = game.scenes[target];
  return {
    ok: true,
    session: {
      ...session,
      sceneId: target,
      checkpoint: targetScene.checkpoint ? target : session.checkpoint,
      state,
      history,
      status: targetScene.endingKind ? 'completed' : 'active',
    },
  };
}

export function selectChoice(game: GameDefinition, session: GameSession, choiceId: string): TransitionResult {
  if (session.status === 'completed') return { ok: false, reason: 'completed' };
  const scene = game.scenes[session.sceneId];
  if (!scene) return { ok: false, reason: 'no-scene' };
  const option = findSceneOption(scene, choiceId);
  if (!option) return { ok: false, reason: 'no-transition' };
  if (!isChoiceAvailable(option.choice, session.state)) return { ok: false, reason: 'unavailable-choice' };
  return commitTransition(game, session, scene, option.choice.to, option.choice.effects, option.id);
}

export function continueScene(game: GameDefinition, session: GameSession): TransitionResult {
  if (session.status === 'completed') return { ok: false, reason: 'completed' };
  const scene = game.scenes[session.sceneId];
  if (!scene) return { ok: false, reason: 'no-scene' };
  if (!scene.next) return { ok: false, reason: 'no-transition' };
  return commitTransition(game, session, scene, scene.next);
}

export function buildSceneView(game: GameDefinition, sceneId: string, locale: string, sessionState?: SessionState) {
  const scene = game.scenes[sceneId];
  if (!scene) return null;
  const fallback = game.manifest.fallbackLocale;
  const localized = (value: any): string => typeof value === 'string' ? value : value?.[locale] || value?.[fallback] || '';
  const variant = resolveSceneVariant(scene, sessionState);
  const options = sceneOptions(scene);
  const choices = options.map((option) => ({
    id: option.id,
    direction: option.direction ?? null,
    text: localized(option.choice.text),
    hint: option.choice.hint ? localized(option.choice.hint) : '',
    to: option.choice.to,
    available: sessionState ? isChoiceAvailable(option.choice, sessionState) : true,
  }));
  const legacy = (direction: ChoiceDirection) => {
    const option = options.find((entry) => entry.direction === direction);
    return option ? { text: localized(option.choice.text), hint: option.choice.hint ? localized(option.choice.hint) : '', to: option.choice.to, available: sessionState ? isChoiceAvailable(option.choice, sessionState) : true } : null;
  };
  return {
    sceneId,
    title: variant?.title ? localized(variant.title) : localized(scene.title),
    text: variant?.text ? localized(variant.text) : localized(scene.text),
    chapter: localized(scene.chapter),
    place: variant?.place ? localized(variant.place) : localized(scene.place),
    imageAsset: variant?.imageAsset ?? scene.imageAsset ?? game.manifest.cover,
    musicTheme: variant?.musicTheme ?? scene.musicTheme ?? game.manifest.musicTheme ?? null,
    checkpoint: Boolean(scene.checkpoint),
    endingKind: scene.endingKind ?? null,
    endingLabel: scene.endingLabel ? localized(scene.endingLabel) : undefined,
    objective: scene.objective ? localized(scene.objective) : undefined,
    choices,
    left: legacy('left'),
    right: legacy('right'),
    keyChoice: Boolean(scene.keyChoice),
    next: scene.next ?? null,
    skin: game.manifest.skin ?? 'book',
    glitch: Boolean(game.manifest.glitch),
    ledgerLabel: game.manifest.ledgerLabel ? localized(game.manifest.ledgerLabel) : null,
    genre: game.manifest.genre ? localized(game.manifest.genre) : null,
    variantApplied: Boolean(variant),
  };
}
