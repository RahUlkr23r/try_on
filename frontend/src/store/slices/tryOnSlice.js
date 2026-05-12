import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { tryOnAPI } from '../../services/api';

export const startTryOn = createAsyncThunk('tryOn/start', async ({ image, clothingId, gender }, { rejectWithValue }) => {
  try {
    const formData = new FormData();
    formData.append('image', { uri: image.uri, type: image.type || 'image/jpeg', name: 'photo.jpg' });
    formData.append('clothing_id', clothingId);
    if (gender) formData.append('gender', gender);
    const response = await tryOnAPI.process(formData);
    return response.data.data;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Try-on failed');
  }
});

export const pollJobStatus = createAsyncThunk('tryOn/poll', async (jobId, { rejectWithValue }) => {
  try {
    const response = await tryOnAPI.getJobStatus(jobId);
    return response.data.data;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Status check failed');
  }
});

export const fetchHistory = createAsyncThunk('tryOn/history', async ({ offset = 0, limit = 20 }, { rejectWithValue }) => {
  try {
    const response = await tryOnAPI.getHistory(offset, limit);
    return response.data.data;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Failed to load history');
  }
});

const tryOnSlice = createSlice({
  name: 'tryOn',
  initialState: {
    currentJob: null,
    jobStatus: 'idle', // idle, uploading, processing, completed, failed
    result: null,
    history: [],
    historyTotal: 0,
    isLoading: false,
    error: null,
  },
  reducers: {
    resetJob: (state) => { state.currentJob = null; state.jobStatus = 'idle'; state.result = null; state.error = null; },
    clearTryOnError: (state) => { state.error = null; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(startTryOn.pending, (state) => { state.jobStatus = 'uploading'; state.isLoading = true; state.error = null; })
      .addCase(startTryOn.fulfilled, (state, action) => {
        state.jobStatus = 'processing'; state.currentJob = action.payload; state.isLoading = false;
      })
      .addCase(startTryOn.rejected, (state, action) => {
        state.jobStatus = 'failed'; state.isLoading = false; state.error = action.payload;
      })
      .addCase(pollJobStatus.fulfilled, (state, action) => {
        const job = action.payload;
        state.currentJob = job;
        if (job.status === 'completed') {
          state.jobStatus = 'completed'; state.result = job;
        } else if (job.status === 'failed') {
          state.jobStatus = 'failed'; state.error = 'Processing failed';
        }
      })
      .addCase(fetchHistory.pending, (state) => { state.isLoading = true; })
      .addCase(fetchHistory.fulfilled, (state, action) => {
        state.isLoading = false; state.history = action.payload.items; state.historyTotal = action.payload.total;
      })
      .addCase(fetchHistory.rejected, (state, action) => {
        state.isLoading = false; state.error = action.payload;
      });
  },
});

export const { resetJob, clearTryOnError } = tryOnSlice.actions;
export default tryOnSlice.reducer;
