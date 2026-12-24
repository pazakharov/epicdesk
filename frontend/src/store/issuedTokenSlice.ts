import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { IssuedAgentTokenDto } from '../api/generated/api';

interface IssuedTokenState {
  value: IssuedAgentTokenDto | null;
}

const initialState: IssuedTokenState = { value: null };

/** Хранит только что выпущенный токен агента только в памяти; после перезагрузки он скрыт навсегда. */
const issuedTokenSlice = createSlice({
  name: 'issuedToken',
  initialState,
  reducers: {
    issuedTokenSet(state, action: PayloadAction<IssuedAgentTokenDto>) {
      state.value = action.payload;
    },
    issuedTokenCleared(state) {
      state.value = null;
    },
  },
});

export const issuedTokenActions = issuedTokenSlice.actions;
export const issuedTokenReducer = issuedTokenSlice.reducer;
