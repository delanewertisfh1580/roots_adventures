export type PrototypeChoice = { id: string; label: string; next: string };
export type PrototypeScene = {
  id: string;
  title: string;
  text: string;
  next?: string;
  choices?: PrototypeChoice[];
  ending?: boolean;
  layout?: { x: number; y: number };
};
export type PrototypeStory = { id: string; locale: string; entry: string; scenes: PrototypeScene[] };

export function validatePrototypeStory(value: unknown): string[] {
  if (!value || typeof value !== 'object') return ['Story must be an object.'];
  const story = value as Partial<PrototypeStory>;
  const errors: string[] = [];
  if (story.id !== 'roots-menu-spike') errors.push('Story id must stay roots-menu-spike.');
  if (!story.entry || typeof story.entry !== 'string') errors.push('Story entry must be a scene id.');
  if (!Array.isArray(story.scenes) || story.scenes.length === 0) return [...errors, 'Story must contain at least one scene.'];
  const ids = new Set<string>();
  for (const scene of story.scenes) {
    if (!scene.id || ids.has(scene.id)) errors.push(`Missing or duplicate scene id: ${scene.id ?? ''}`);
    else ids.add(scene.id);
    if (!scene.title || !scene.text) errors.push(`Scene ${scene.id ?? '(unknown)'} needs a title and text.`);
  }
  if (story.entry && !ids.has(story.entry)) errors.push(`Unknown entry scene: ${story.entry}`);
  for (const scene of story.scenes) {
    if (scene.next && !ids.has(scene.next)) errors.push(`Scene ${scene.id} points to unknown next scene: ${scene.next}`);
    for (const choice of scene.choices ?? []) {
      if (!choice.id || !choice.label) errors.push(`Scene ${scene.id} has an incomplete choice.`);
      if (!ids.has(choice.next)) errors.push(`Choice ${choice.id} points to unknown scene: ${choice.next}`);
    }
  }
  return errors;
}
