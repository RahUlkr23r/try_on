import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { tryOnAPI } from '../../services/api';

export const fetchCatalog = createAsyncThunk('catalog/fetch', async ({ category, page }, { rejectWithValue }) => {
  try {
    const response = await tryOnAPI.getCatalog(category, page);
    return response.data.data;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Failed to load catalog');
  }
});

const catalogSlice = createSlice({
  name: 'catalog',
  initialState: {
    items: [],
    total: 0,
    selectedCategory: null,
    selectedItem: null,
    isLoading: false,
    error: null,
  },
  reducers: {
    setCategory: (state, action) => { state.selectedCategory = action.payload; },
    selectItem: (state, action) => { state.selectedItem = action.payload; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCatalog.pending, (state) => { state.isLoading = true; })
      .addCase(fetchCatalog.fulfilled, (state, action) => {
        state.isLoading = false; state.items = action.payload.items; state.total = action.payload.total;
      })
      .addCase(fetchCatalog.rejected, (state, action) => {
        state.isLoading = false; state.error = action.payload;
      });
  },
});

export const { setCategory, selectItem } = catalogSlice.actions;
export default catalogSlice.reducer;
