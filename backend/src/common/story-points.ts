export const STORY_POINT_VALUES = [1, 2, 3, 5, 8, 13, 21] as const;

export type StoryPointValue = (typeof STORY_POINT_VALUES)[number];

export function isStoryPointValue(value: unknown): value is StoryPointValue {
  return typeof value === 'number' && (STORY_POINT_VALUES as readonly number[]).includes(value);
}
