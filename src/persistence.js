export const GAME_ID = 'roots-adventures';
export const SAVE_VERSION = 1;

export function storageKeys(gameId = GAME_ID) {
  return {
    progress: `roots:save:v${SAVE_VERSION}:${gameId}`,
    choices: `roots:choices:v${SAVE_VERSION}:${gameId}`,
  };
}

export function readProgress(storage, graph, checkpointIds, gameId = GAME_ID) {
  const keys = storageKeys(gameId);
  try {
    const saved = JSON.parse(storage.getItem(keys.progress) || 'null');
    if (saved?.gameId === gameId && saved.version === SAVE_VERSION && graph[saved.lastScene]) {
      const checkpoint = checkpointIds.includes(saved.checkpoint) ? saved.checkpoint : checkpointIds[0];
      return { gameId, version: SAVE_VERSION, checkpoint, lastScene: saved.lastScene };
    }
  } catch {
    // Treat corrupt or inaccessible storage as a new session without deleting it.
  }

  // Preserve checkpoints created by the original single-screen release.
  try {
    const legacy = JSON.parse(storage.getItem('roots-adventures-checkpoint-v1') || 'null');
    if (checkpointIds.includes(legacy?.checkpoint) && graph[legacy.checkpoint]) {
      const migrated = { gameId, version: SAVE_VERSION, checkpoint: legacy.checkpoint, lastScene: legacy.checkpoint };
      storage.setItem(keys.progress, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    // Storage can be disabled in privacy modes; keep the game playable.
  }
  return null;
}

export function writeProgress(storage, progress, checkpointIds, gameId = GAME_ID) {
  if (!progress || progress.gameId !== gameId || progress.version !== SAVE_VERSION) return false;
  if (!checkpointIds.includes(progress.checkpoint) || typeof progress.lastScene !== 'string') return false;
  try {
    storage.setItem(storageKeys(gameId).progress, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function readChoiceHistory(storage, gameId = GAME_ID) {
  try {
    const history = JSON.parse(storage.getItem(storageKeys(gameId).choices) || '[]');
    return Array.isArray(history)
      ? history.filter((entry) => entry && typeof entry.sceneId === 'string' && ['left', 'right'].includes(entry.choiceId))
      : [];
  } catch {
    return [];
  }
}

export function clearChoiceHistory(storage, gameId = GAME_ID) {
  try {
    storage.removeItem(storageKeys(gameId).choices);
    return true;
  } catch {
    return false;
  }
}

export function recordKeyChoice(storage, graph, sceneId, choiceId, gameId = GAME_ID) {
  const node = graph[sceneId];
  if (!node?.keyChoice || !['left', 'right'].includes(choiceId) || !node[choiceId]) return false;
  const history = readChoiceHistory(storage, gameId);
  history.push({ sceneId, choiceId });
  try {
    storage.setItem(storageKeys(gameId).choices, JSON.stringify(history));
    return true;
  } catch {
    return false;
  }
}
