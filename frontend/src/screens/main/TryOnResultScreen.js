import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Share } from 'react-native';

const TryOnResultScreen = ({ navigation, route }) => {
  const { result } = route.params || {};

  const handleShare = async () => {
    try { await Share.share({ message: 'Check out my virtual try-on! 🎉', url: result?.resultImageUrl }); } catch (e) {}
  };

  return (
    <ScrollView style={s.container}>
      <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
        <Text style={s.backText}>← Back</Text></TouchableOpacity>
      <Text style={s.title}>Try-On Result ✨</Text>
      <View style={s.resultBox}><Text style={{ fontSize: 80 }}>👤</Text>
        <Text style={s.resultLabel}>AI-Generated Result</Text></View>
      <View style={s.statsRow}>
        <View style={s.statCard}><Text style={s.statVal}>{((result?.qualityScore || 0.85) * 100).toFixed(0)}%</Text>
          <Text style={s.statLbl}>Quality</Text></View>
        <View style={s.statCard}><Text style={s.statVal}>{((result?.confidence || 0.92) * 100).toFixed(0)}%</Text>
          <Text style={s.statLbl}>Confidence</Text></View>
      </View>
      <View style={s.actions}>
        <TouchableOpacity style={s.actionBtn} onPress={handleShare}><Text style={s.actText}>📤 Share</Text></TouchableOpacity>
        <TouchableOpacity style={s.actionBtn}><Text style={s.actText}>💾 Save</Text></TouchableOpacity>
        <TouchableOpacity style={s.actionBtn}><Text style={s.actText}>🔖 Bookmark</Text></TouchableOpacity>
      </View>
      <TouchableOpacity style={s.recsBtn} onPress={() => navigation.navigate('Recommendations', { jobId: result?.jobId })}>
        <Text style={s.recsBtnText}>🛍️ Find Similar Products</Text></TouchableOpacity>
      <TouchableOpacity style={s.tryAgainBtn} onPress={() => navigation.navigate('TryOn')}>
        <Text style={s.tryAgainText}>Try Another Outfit</Text></TouchableOpacity>
    </ScrollView>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A', paddingHorizontal: 20, paddingTop: 56 },
  backBtn: { marginBottom: 16 }, backText: { color: '#6C5CE7', fontSize: 16, fontWeight: '600' },
  title: { color: '#FFF', fontSize: 24, fontWeight: 'bold', marginBottom: 20 },
  resultBox: { height: 400, backgroundColor: '#1A1A2E', borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  resultLabel: { color: '#8B8BA3', marginTop: 16, fontSize: 14 },
  statsRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
  statCard: { flex: 1, backgroundColor: '#1A1A2E', borderRadius: 14, padding: 16, alignItems: 'center' },
  statVal: { color: '#6C5CE7', fontSize: 28, fontWeight: 'bold' }, statLbl: { color: '#8B8BA3', fontSize: 12, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  actionBtn: { flex: 1, backgroundColor: '#1A1A2E', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  actText: { color: '#CCC', fontSize: 13, fontWeight: '600' },
  recsBtn: { backgroundColor: '#6C5CE7', paddingVertical: 16, borderRadius: 16, alignItems: 'center', marginTop: 20 },
  recsBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  tryAgainBtn: { borderWidth: 1, borderColor: '#6C5CE7', paddingVertical: 14, borderRadius: 16, alignItems: 'center', marginTop: 12, marginBottom: 40 },
  tryAgainText: { color: '#6C5CE7', fontSize: 15, fontWeight: '600' },
});

export default TryOnResultScreen;
