import React, { useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Dimensions } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { fetchCatalog, setCategory, selectItem } from '../../store/slices/catalogSlice';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 52) / 2;

const categories = ['All', 'Shirts', 'T-Shirts', 'Pants', 'Dresses', 'Jackets', 'Kurtas', 'Ethnic'];

const CatalogScreen = ({ navigation }) => {
  const dispatch = useDispatch();
  const { items, selectedCategory, isLoading } = useSelector((state) => state.catalog);

  useEffect(() => {
    dispatch(fetchCatalog({ category: selectedCategory === 'All' ? null : selectedCategory, page: 1 }));
  }, [selectedCategory]);

  const handleSelectItem = (item) => {
    dispatch(selectItem(item));
    navigation.navigate('TryOn', { clothingItem: item });
  };

  const renderItem = ({ item }) => (
    <TouchableOpacity style={styles.card} onPress={() => handleSelectItem(item)} activeOpacity={0.8}>
      <View style={styles.imageBox}><Text style={styles.imageEmoji}>👕</Text></View>
      <View style={styles.cardInfo}>
        <Text style={styles.cardName} numberOfLines={1}>{item.name || 'Clothing Item'}</Text>
        <Text style={styles.cardBrand}>{item.brand || 'Brand'}</Text>
        <View style={styles.cardFooter}>
          <Text style={styles.cardCategory}>{item.category}</Text>
          <TouchableOpacity style={styles.tryBtn}><Text style={styles.tryBtnText}>Try</Text></TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Clothing Catalog</Text>
        <Text style={styles.subtitle}>{items.length || 0} items available</Text>
      </View>

      <FlatList horizontal data={categories} showsHorizontalScrollIndicator={false}
        style={styles.categories} contentContainerStyle={{ paddingHorizontal: 16 }}
        keyExtractor={(item) => item}
        renderItem={({ item }) => (
          <TouchableOpacity style={[styles.chip, selectedCategory === item && styles.chipActive]}
            onPress={() => dispatch(setCategory(item))}>
            <Text style={[styles.chipText, selectedCategory === item && styles.chipTextActive]}>{item}</Text>
          </TouchableOpacity>
        )} />

      <FlatList data={items.length > 0 ? items : Array.from({ length: 8 }, (_, i) => ({
          id: String(i), name: ['Blue Denim Shirt', 'Slim Fit Chinos', 'Cotton T-Shirt', 'Casual Jacket',
            'Printed Kurta', 'Formal Blazer', 'Sports Polo', 'Linen Shirt'][i],
          brand: ['Levi\'s', 'H&M', 'Uniqlo', 'Zara', 'FabIndia', 'Arrow', 'Nike', 'Marks'][i],
          category: ['Shirts', 'Pants', 'T-Shirts', 'Jackets', 'Kurtas', 'Blazers', 'T-Shirts', 'Shirts'][i],
        }))}
        numColumns={2} columnWrapperStyle={styles.row} contentContainerStyle={styles.grid}
        keyExtractor={(item) => item.id} renderItem={renderItem}
        ListEmptyComponent={<Text style={styles.emptyText}>No items found</Text>}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A' },
  header: { paddingHorizontal: 20, paddingTop: 56, paddingBottom: 12 },
  title: { color: '#FFF', fontSize: 24, fontWeight: 'bold' },
  subtitle: { color: '#8B8BA3', fontSize: 13, marginTop: 4 },
  categories: { maxHeight: 44, marginBottom: 12 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#1A1A2E', marginRight: 8, borderWidth: 1, borderColor: '#2A2A3E' },
  chipActive: { backgroundColor: '#6C5CE7', borderColor: '#6C5CE7' },
  chipText: { color: '#8B8BA3', fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: '#FFF' },
  grid: { paddingHorizontal: 16, paddingBottom: 100 },
  row: { gap: 12, marginBottom: 12 },
  card: { width: CARD_WIDTH, backgroundColor: '#1A1A2E', borderRadius: 16, overflow: 'hidden' },
  imageBox: { height: 160, backgroundColor: '#2A2A3E', justifyContent: 'center', alignItems: 'center' },
  imageEmoji: { fontSize: 48 },
  cardInfo: { padding: 12 },
  cardName: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  cardBrand: { color: '#8B8BA3', fontSize: 12, marginTop: 2 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  cardCategory: { color: '#6C5CE7', fontSize: 11, fontWeight: '600' },
  tryBtn: { backgroundColor: '#6C5CE720', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8 },
  tryBtnText: { color: '#6C5CE7', fontSize: 12, fontWeight: '700' },
  emptyText: { color: '#4A4A6A', textAlign: 'center', marginTop: 60, fontSize: 15 },
});

export default CatalogScreen;
