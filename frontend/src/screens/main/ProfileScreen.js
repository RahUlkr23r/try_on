import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { userAPI } from '../../services/api';

const ProfileScreen = ({ navigation }) => {
  const { user, logout } = useAuth();
  const [subscription, setSubscription] = useState(null);
  const [usage, setUsage] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [subRes, useRes] = await Promise.allSettled([userAPI.getSubscription(), userAPI.getUsage()]);
        if (subRes.status === 'fulfilled') setSubscription(subRes.value.data.data);
        if (useRes.status === 'fulfilled') setUsage(useRes.value.data.data);
      } catch (e) {}
    };
    load();
  }, []);

  const planColors = { free: '#8B8BA3', basic: '#00B894', pro: '#6C5CE7', enterprise: '#E17055' };

  return (
    <ScrollView style={s.container}>
      <View style={s.header}>
        <View style={s.avatar}><Text style={s.avatarText}>{(user?.firstName?.[0] || 'U').toUpperCase()}</Text></View>
        <Text style={s.name}>{user?.firstName} {user?.lastName}</Text>
        <Text style={s.email}>{user?.email}</Text>
        <View style={[s.planBadge, { backgroundColor: (planColors[subscription?.plan] || '#8B8BA3') + '30' }]}>
          <Text style={[s.planText, { color: planColors[subscription?.plan] || '#8B8BA3' }]}>
            {(subscription?.plan || 'free').toUpperCase()} PLAN</Text></View>
      </View>

      <View style={s.section}>
        <Text style={s.sectionTitle}>Usage This Month</Text>
        {['tryOns', 'storage', 'apiCalls'].map((key) => {
          const data = usage?.[key] || { used: 0, limit: 5, percentage: 0 };
          const labels = { tryOns: 'Try-Ons', storage: 'Storage (MB)', apiCalls: 'API Calls' };
          return (
            <View key={key} style={s.usageRow}>
              <View style={s.usageInfo}>
                <Text style={s.usageLabel}>{labels[key]}</Text>
                <Text style={s.usageVal}>{data.used} / {data.limit}</Text>
              </View>
              <View style={s.progressBg}><View style={[s.progressFill, { width: `${Math.min(data.percentage, 100)}%` }]} /></View>
            </View>
          );
        })}
      </View>

      <View style={s.section}>
        <Text style={s.sectionTitle}>Account</Text>
        {[
          { label: '💎 Subscription', screen: 'Subscription' },
          { label: '⚙️ Settings', screen: 'Settings' },
          { label: '📋 Invoices', screen: 'Settings' },
          { label: '❓ Help & Support', screen: 'Settings' },
        ].map((item, i) => (
          <TouchableOpacity key={i} style={s.menuItem} onPress={() => navigation.navigate(item.screen)}>
            <Text style={s.menuText}>{item.label}</Text><Text style={s.menuArrow}>→</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={s.logoutBtn} onPress={logout}>
        <Text style={s.logoutText}>Sign Out</Text></TouchableOpacity>
      <View style={{ height: 100 }} />
    </ScrollView>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A', paddingHorizontal: 20, paddingTop: 56 },
  header: { alignItems: 'center', marginBottom: 30 },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#6C5CE7', justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  avatarText: { color: '#FFF', fontSize: 32, fontWeight: 'bold' },
  name: { color: '#FFF', fontSize: 22, fontWeight: 'bold' },
  email: { color: '#8B8BA3', fontSize: 14, marginTop: 4 },
  planBadge: { marginTop: 10, paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20 },
  planText: { fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  section: { marginBottom: 24 },
  sectionTitle: { color: '#FFF', fontSize: 18, fontWeight: '700', marginBottom: 14 },
  usageRow: { marginBottom: 14 },
  usageInfo: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  usageLabel: { color: '#8B8BA3', fontSize: 13 }, usageVal: { color: '#CCC', fontSize: 13, fontWeight: '600' },
  progressBg: { height: 6, backgroundColor: '#1A1A2E', borderRadius: 3 },
  progressFill: { height: 6, backgroundColor: '#6C5CE7', borderRadius: 3 },
  menuItem: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#1A1A2E', borderRadius: 14, padding: 16, marginBottom: 8 },
  menuText: { color: '#FFF', fontSize: 15 }, menuArrow: { color: '#4A4A6A', fontSize: 16 },
  logoutBtn: { borderWidth: 1, borderColor: '#FF6474', paddingVertical: 14, borderRadius: 14, alignItems: 'center', marginTop: 8 },
  logoutText: { color: '#FF6474', fontSize: 15, fontWeight: '600' },
});

export default ProfileScreen;
