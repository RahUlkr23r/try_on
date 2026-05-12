import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { authAPI } from '../../services/api';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const loginUser = createAsyncThunk('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    const response = await authAPI.login(credentials);
    const { accessToken, refreshToken, user } = response.data.data;
    await AsyncStorage.setItem('accessToken', accessToken);
    await AsyncStorage.setItem('refreshToken', refreshToken);
    await AsyncStorage.setItem('user', JSON.stringify(user));
    return response.data.data;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Login failed');
  }
});

export const registerUser = createAsyncThunk('auth/register', async (userData, { rejectWithValue }) => {
  try {
    const response = await authAPI.register(userData);
    const { accessToken, refreshToken, user } = response.data.data;
    await AsyncStorage.setItem('accessToken', accessToken);
    await AsyncStorage.setItem('refreshToken', refreshToken);
    await AsyncStorage.setItem('user', JSON.stringify(user));
    return response.data.data;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Registration failed');
  }
});

export const logoutUser = createAsyncThunk('auth/logout', async () => {
  try { await authAPI.logout(); } catch (e) { /* ignore */ }
  await AsyncStorage.multiRemove(['accessToken', 'refreshToken', 'user']);
});

export const restoreSession = createAsyncThunk('auth/restore', async (_, { rejectWithValue }) => {
  try {
    const userStr = await AsyncStorage.getItem('user');
    const token = await AsyncStorage.getItem('accessToken');
    if (!userStr || !token) throw new Error('No session');
    await authAPI.verify();
    return JSON.parse(userStr);
  } catch (error) {
    await AsyncStorage.multiRemove(['accessToken', 'refreshToken', 'user']);
    return rejectWithValue('Session expired');
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    isAuthenticated: false,
    isLoading: true,
    error: null,
  },
  reducers: {
    clearError: (state) => { state.error = null; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.pending, (state) => { state.isLoading = true; state.error = null; })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.isLoading = false; state.isAuthenticated = true; state.user = action.payload.user;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.isLoading = false; state.error = action.payload;
      })
      .addCase(registerUser.pending, (state) => { state.isLoading = true; state.error = null; })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.isLoading = false; state.isAuthenticated = true; state.user = action.payload.user;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.isLoading = false; state.error = action.payload;
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null; state.isAuthenticated = false; state.isLoading = false;
      })
      .addCase(restoreSession.pending, (state) => { state.isLoading = true; })
      .addCase(restoreSession.fulfilled, (state, action) => {
        state.isLoading = false; state.isAuthenticated = true; state.user = action.payload;
      })
      .addCase(restoreSession.rejected, (state) => {
        state.isLoading = false; state.isAuthenticated = false; state.user = null;
      });
  },
});

export const { clearError } = authSlice.actions;
export default authSlice.reducer;
