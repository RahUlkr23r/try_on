import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Linking } from 'react-native';
import { recommendationAPI } from '../../services/api';

const RecommendationsScreen = ({ navigation, route }) => {
  const { jobId } = route.params || {};
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await recommendationAPI.generate(jobId || 'demo', 10);
        setRecommendations(res.data.data.recommendations || []);
      } catch (e) {
        // Use mock data
        setRecommendations([
          { rank: 1, name: 'Blue Denim Shirt', platform: 'flipkart', price: 1299, originalPrice: 1999, discount: 35, rating: 4.3, reviews: 234, similarity: 0.94 },
          { rank: 2, name: 'Slim Fit Chinos', platform: 'myntra', price: 999, originalPrice: 1499, discount: 33, rating: 4.1, reviews: 156, similarity: 0.89 },
          { rank: 3, name: 'Cotton T-Shirt', platform: 'ajio', price: 599, originalPrice: 899, discount: 33, rating: 4.5, reviews: 432, similarity: 0.87 },
          { rank: 4, name: 'Casual Jacket', platform: 'flipkart', price: 2499, originalPrice: 3999, discount: 37, rating: 4.2, reviews: 89, similarity: 0.82 },
        ]);
      }
      setLoading(false);
    };
    load();
  }, [jobId]);

  const platformColors = { flipkart: '#2874F0', myntra: '#FF3F6C', ajio: '#3D3D3D' };

  const renderItem = ({ item }) => (
    <TouchableOpacity style={s.card} onPress={() => item.affiliateLink && Linking.openURL(item.affiliateLink)}>
      <View style={s.imageBox}><Text style={{ fontSize: 36 }}>👕</Text>
        <View style={[s.platformBadge, { backgroundColor: platformColors[item.platform] || '#6C5CE7' }]}>
          <Text style={s.platformText}>{item.platform?.toUpperCase()}</Text></View>
      </View>
      <View style={s.info}>
        <Text style={s.name} numberOfLines={1}>{item.name}</Text>
        <View style={s.priceRow}>
          <Text style={s.price}>₹{item.price}</Text>
          <Text style={s.originalPrice}>₹{item.originalPrice}</Text>
          <View style={s.discountBadge}><Text style={s.discountText}>{item.discount}% OFF</Text></View>
        </View>
        <View style={s.metaRow}>
          <Text style={s.rating}>⭐ {item.rating?.toFixed(1)} ({item.reviews})</Text>
          <Text style={s.similarity}>{(item.similarity * 100).toFixed(0)}% match</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={s.container}>
      <TouchableOpacity onPress={() => navigation.goBack()}><Text style={s.back}>← Back</Text></TouchableOpacity>
      <Text style={s.title}>Similar Products 🛍️</Text>
      <Text style={s.subtitle}>Based on your try-on result</Text>
      <FlatList data={recommendations} keyExtractor={(_, i) => String(i)} renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 40 }}
        ListEmptyComponent={<Text style={s.empty}>No recommendations available</Text>} />
    </View>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A', paddingHorizontal: 20, paddingTop: 56 },
  back: { color: '#6C5CE7', fontSize: 16, fontWeight: '600', marginBottom: 16 },
  title: { color: '#FFF', fontSize: 24, fontWeight: 'bold' },
  subtitle: { color: '#8B8BA3', fontSize: 13, marginTop: 4, marginBottom: 20 },
  card: { flexDirection: 'row', backgroundColor: '#1A1A2E', borderRadius: 16, overflow: 'hidden', marginBottom: 12 },
  imageBox: { width: 100, height: 110, backgroundColor: '#2A2A3E', justifyContent: 'center', alignItems: 'center' },
  platformBadge: { position: 'absolute', top: 6, left: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  platformText: { color: '#FFF', fontSize: 8, fontWeight: '800', letterSpacing: 0.5 },
  info: { flex: 1, padding: 12, justifyContent: 'center' },
  name: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  priceRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 6 },
  price: { color: '#6C5CE7', fontSize: 16, fontWeight: 'bold' },
  originalPrice: { color: '#4A4A6A', fontSize: 12, textDecorationLine: 'line-through' },
  discountBadge: { backgroundColor: '#00B89420', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  discountText: { color: '#00B894', fontSize: 10, fontWeight: '700' },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  rating: { color: '#8B8BA3', fontSize: 11 },
  similarity: { color: '#6C5CE7', fontSize: 11, fontWeight: '600' },
  empty: { color: '#4A4A6A', textAlign: 'center', marginTop: 60 },
});

export default RecommendationsScreen;
