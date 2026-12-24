import type { AppDispatch } from '../store';
import { taskBoardApi } from './generated/api';

/**
 * Сгенерированные эндпоинты инвалидируют только собственный тег OpenAPI. Мутации в одной
 * области также меняют счётчики, карточки на досках и деревья проекта, поэтому после мутации
 * мы обновляем все запросы в рамках проекта. Набор данных небольшой.
 */
export const ALL_DATA_TAGS = [
  'projects',
  'invitations',
  'work-items',
  'statuses',
  'boards',
  'sprints',
  'comments',
  'agents',
  'agent-tokens',
] as const;

export async function invalidateAllData(dispatch: AppDispatch): Promise<void> {
  // Во время выполнения dispatch возвращает промис thunk, который разрешается, когда активные запросы завершают повторную загрузку.
  await dispatch(taskBoardApi.util.invalidateTags([...ALL_DATA_TAGS]));
}
