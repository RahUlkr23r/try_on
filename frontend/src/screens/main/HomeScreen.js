import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions, RefreshControl } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { userAPI, recommendationAPI } from '../../services/api';

const { width } = Dimensions.get('window');

const HomeScreen = ({ navigation }) => {
  const { user } = useAuth();
  const [usage, setUsage] = useState(null);
  const [trending, setTrending] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const [usageRes, trendingRes] = await Promise.allSettled([
        userAPI.getUsage(), recommendationAPI.getTrending('week', 6),
      ]);
      if (usageRes.status === 'fulfilled') setUsage(usageRes.value.data.data);
      if (trendingRes.status === 'fulfilled') setTrending(trendingRes.value.data.data || []);
    } catch (e) { /* silent */ }
  };

  useEffect(() => { loadData(); }, []);

  const onRefresh = async () => { setRefreshing(true); await loadData(); setRefreshing(false); };

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good Morning';
    if (h < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  return (
    <ScrollView style={styles.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6C5CE7" />}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>{greeting()} 👋</Text>
          <Text style={styles.userName}>{user?.firstName || 'User'}</Text>
        </View>
        <TouchableOpacity style={styles.avatarBtn} onPress={() => navigation.navigate('Profile')}>
          <Text style={styles.avatarText}>{(user?.firstName?.[0] || 'U').toUpperCase()}</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Action */}
      <TouchableOpacity style={styles.tryOnCard} onPress={() => navigation.navigate('TryOn')} activeOpacity={0.85}>
        <View style={styles.tryOnContent}>
          <Text style={styles.tryOnEmoji}>✨</Text>
          <Text style={styles.tryOnTitle}>Start Virtual Try-On</Text>
          <Text style={styles.tryOnSubtitle}>Upload a photo & try clothes instantly</Text>
        </View>
        <View style={styles.tryOnArrow}><Text style={styles.arrowText}>→</Text></View>
      </TouchableOpacity>

      {/* Usage Stats */}
      {usage && (
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{usage.tryOns?.used || 0}</Text>
            <Text style={styles.statLabel}>Try-Ons Used</Text>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${Math.min(usage.tryOns?.percentage || 0, 100)}%` }]} />
            </View>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{usage.tryOns?.limit || 5}</Text>
            <Text style={styles.statLabel}>Monthly Limit</Text>
            <Text style={styles.statDays}>{usage.period?.daysRemaining || 0} days left</Text>
          </View>
        </View>
      )}

      {/* Quick Actions Grid */}
      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.actionsGrid}>
        {[
          { emoji: '👔', label: 'Catalog', screen: 'Catalog' },
          { emoji: '📸', label: 'Try On', screen: 'TryOn' },
          { emoji: '📋', label: 'History', screen: 'History' },
          { emoji: '💎', label: 'Upgrade', screen: 'Subscription' },
        ].map((action, i) => (
          <TouchableOpacity key={i} style={styles.actionCard} onPress={() => navigation.navigate(action.screen)}>
            <Text style={styles.actionEmoji}>{action.emoji}</Text>
            <Text style={styles.actionLabel}>{action.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Trending */}
      <Text style={styles.sectionTitle}>Trending This Week 🔥</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.trendingScroll}>
        {(trending.length > 0 ? trending : [
          { name: 'Blue Denim Shirt', price: 1299, rating: 4.5 },
          { name: 'Slim Fit Chinos', price: 999, rating: 4.3 },
          { name: 'Cotton T-Shirt', price: 599, rating: 4.7 },
          { name: 'Casual Jacket', price: 2499, rating: 4.4 },
        ]).map((item, i) => (
          <TouchableOpacity key={i} style={styles.trendingCard} onPress={() => navigation.navigate('Catalog')}>
            <View style={styles.trendingImage}><Text style={styles.trendingEmoji}>👕</Text></View>
            <Text style={styles.trendingName} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.trendingPrice}>₹{item.price || 999}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <View style={{ height: 20 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 10 },
  greeting: { color: '#8B8BA3', fontSize: 14 },
  userName: { color: '#FFF', fontSize: 24, fontWeight: 'bold', marginTop: 4 },
  avatarBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#6C5CE7', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },
  tryOnCard: { marginHorizontal: 20, marginTop: 20, backgroundColor: '#1A1A2E', borderRadius: 20, padding: 24,
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#6C5CE730' },
  tryOnContent: { flex: 1 },
  tryOnEmoji: { fontSize: 32, marginBottom: 8 },
  tryOnTitle: { color: '#FFF', fontSize: 20, fontWeight: 'bold', marginBottom: 4 },
  tryOnSubtitle: { color: '#8B8BA3', fontSize: 13 },
  tryOnArrow: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#6C5CE7', justifyContent: 'center', alignItems: 'center' },
  arrowText: { color: '#FFF', fontSize: 22, fontWeight: 'bold' },
  statsRow: { flexDirection: 'row', paddingHorizontal: 20, marginTop: 20, gap: 12 },
  statCard: { flex: 1, backgroundColor: '#1A1A2E', borderRadius: 16, padding: 16 },
  statValue: { color: '#6C5CE7', fontSize: 28, fontWeight: 'bold' },
  statLabel: { color: '#8B8BA3', fontSize: 12, marginTop: 4 },
  progressBar: { height: 4, backgroundColor: '#2A2A3E', borderRadius: 2, marginTop: 8 },
  progressFill: { height: 4, backgroundColor: '#6C5CE7', borderRadius: 2 },
  statDays: { color: '#4A4A6A', fontSize: 11, marginTop: 8 },
  sectionTitle: { color: '#FFF', fontSize: 18, fontWeight: '700', marginLeft: 20, marginTop: 24, marginBottom: 12 },
  actionsGrid: { flexDirection: 'row', paddingHorizontal: 20, gap: 12 },
  actionCard: { flex: 1, backgroundColor: '#1A1A2E', borderRadius: 16, padding: 16, alignItems: 'center' },
  actionEmoji: { fontSize: 28, marginBottom: 8 },
  actionLabel: { color: '#CCC', fontSize: 12, fontWeight: '600' },
  trendingScroll: { paddingLeft: 20 },
  trendingCard: { width: 140, marginRight: 12, backgroundColor: '#1A1A2E', borderRadius: 16, overflow: 'hidden' },
  trendingImage: { height: 120, backgroundColor: '#2A2A3E', justifyContent: 'center', alignItems: 'center' },
  trendingEmoji: { fontSize: 40 },
  trendingName: { color: '#FFF', fontSize: 13, fontWeight: '600', paddingHorizontal: 10, paddingTop: 10 },
  trendingPrice: { color: '#6C5CE7', fontSize: 14, fontWeight: 'bold', paddingHorizontal: 10, paddingBottom: 12, paddingTop: 4 },
});

export default HomeScreen;
