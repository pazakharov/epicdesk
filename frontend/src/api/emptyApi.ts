import { createApi } from '@reduxjs/toolkit/query/react';
import { baseQuery } from './baseQuery';

/** Пустое API, расширяемое сгенерированными эндпоинтами. baseUrl /api/v1 находится в baseQuery.ts. */
export const emptyApi = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: [],
  endpoints: () => ({}),
});
