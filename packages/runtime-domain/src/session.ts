import type { ChoiceCondition, ChoiceDirection, GameDefinition, GameSession, InitialState, SceneChoice, SessionState, StateEffect, StoryScene } from '@roots/contracts';

export type TransitionResult =
  | { ok: true; session: GameSession }
  | { ok: false; reason: 'no-scene' | 'no-transition' | 'unavailable-choice' | 'completed' };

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

function commitTransition(game: GameDefinition, session: GameSession, scene: StoryScene, target: string, effects: StateEffect[] = [], direction?: ChoiceDirection): TransitionResult {
  const state = applyEffects(session.state, effects);
  if (!state.visited.includes(session.sceneId)) state.visited.push(session.sceneId);
  if (!state.visited.includes(target)) state.visited.push(target);
  const history = direction && scene.keyChoice ? [...session.history, { sceneId: session.sceneId, choiceId: direction }] : session.history;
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

export function selectChoice(game: GameDefinition, session: GameSession, direction: ChoiceDirection): TransitionResult {
  if (session.status === 'completed') return { ok: false, reason: 'completed' };
  const scene = game.scenes[session.sceneId];
  if (!scene) return { ok: false, reason: 'no-scene' };
  const choice = scene[direction];
  if (!choice) return { ok: false, reason: 'no-transition' };
  if (!isChoiceAvailable(choice, session.state)) return { ok: false, reason: 'unavailable-choice' };
  return commitTransition(game, session, scene, choice.to, choice.effects, direction);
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
  const choices = (['left', 'right'] as const).flatMap((direction) => {
    const choice = scene[direction];
    if (!choice) return [];
    return [{ direction, text: localized(choice.text), to: choice.to, available: sessionState ? isChoiceAvailable(choice, sessionState) : true }];
  });
  return {
    sceneId,
    title: localized(scene.title),
    text: localized(scene.text),
    chapter: localized(scene.chapter),
    place: localized(scene.place),
    imageAsset: scene.imageAsset ?? game.manifest.cover,
    checkpoint: Boolean(scene.checkpoint),
    endingKind: scene.endingKind ?? null,
    choices,
    left: scene.left ? { text: localized(scene.left.text), to: scene.left.to, available: sessionState ? isChoiceAvailable(scene.left, sessionState) : true } : null,
    right: scene.right ? { text: localized(scene.right.text), to: scene.right.to, available: sessionState ? isChoiceAvailable(scene.right, sessionState) : true } : null,
    keyChoice: Boolean(scene.keyChoice),
    next: scene.next ?? null,
  };
}
