import { configureStore } from '@reduxjs/toolkit';
import { taskBoardApi } from '../api/generated/api';
import { authReducer } from './authSlice';
import { issuedTokenReducer } from './issuedTokenSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    issuedToken: issuedTokenReducer,
    [taskBoardApi.reducerPath]: taskBoardApi.reducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(taskBoardApi.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
