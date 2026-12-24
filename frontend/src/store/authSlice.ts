import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { SessionUser } from '../api/session';

export type AuthStatus = 'loading' | 'authenticated' | 'guest';

export interface AuthState {
  accessToken: string | null;
  user: SessionUser | null;
  status: AuthStatus;
}

const initialState: AuthState = {
  accessToken: null,
  user: null,
  status: 'loading',
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    credentialsSet(state, action: PayloadAction<{ accessToken: string; user: SessionUser }>) {
      state.accessToken = action.payload.accessToken;
      state.user = action.payload.user;
      state.status = 'authenticated';
    },
    accessTokenSet(state, action: PayloadAction<string>) {
      state.accessToken = action.payload;
      if (state.status === 'guest') state.status = 'authenticated';
    },
    userSet(state, action: PayloadAction<SessionUser>) {
      state.user = action.payload;
    },
    markGuest(state) {
      state.accessToken = null;
      state.user = null;
      state.status = 'guest';
    },
    sessionExpired(state) {
      state.accessToken = null;
      state.user = null;
      state.status = 'guest';
    },
  },
});

export const authActions = authSlice.actions;
export const authReducer = authSlice.reducer;
