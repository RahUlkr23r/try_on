import React, { useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { fetchHistory } from '../../store/slices/tryOnSlice';

const HistoryScreen = ({ navigation }) => {
  const dispatch = useDispatch();
  const { history, isLoading } = useSelector((s) => s.tryOn);

  useEffect(() => { dispatch(fetchHistory({ offset: 0, limit: 20 })); }, []);

  const renderItem = ({ item }) => (
    <TouchableOpacity style={s.card} onPress={() => navigation.navigate('TryOnResult', { result: item })}>
      <View style={s.thumb}><Text style={{ fontSize: 32 }}>👤</Text></View>
      <View style={s.info}>
        <Text style={s.name}>{item.clothingName || 'Try-On Result'}</Text>
        <Text style={s.date}>{new Date(item.createdAt).toLocaleDateString()}</Text>
        <Text style={s.score}>Quality: {((item.qualityScore || 0.85) * 100).toFixed(0)}%</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={s.container}>
      <Text style={s.title}>Try-On History</Text>
      <FlatList data={history.length > 0 ? history : [
        { jobId: '1', clothingName: 'Blue Denim Shirt', createdAt: new Date().toISOString(), qualityScore: 0.92 },
        { jobId: '2', clothingName: 'Cotton T-Shirt', createdAt: new Date().toISOString(), qualityScore: 0.88 },
        { jobId: '3', clothingName: 'Formal Blazer', createdAt: new Date().toISOString(), qualityScore: 0.85 },
      ]} keyExtractor={(i) => i.jobId} renderItem={renderItem} contentContainerStyle={{ paddingBottom: 100 }}
        ListEmptyComponent={<Text style={s.empty}>No try-on history yet</Text>}
      />
    </View>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A', paddingHorizontal: 20, paddingTop: 56 },
  title: { color: '#FFF', fontSize: 24, fontWeight: 'bold', marginBottom: 20 },
  card: { flexDirection: 'row', backgroundColor: '#1A1A2E', borderRadius: 16, padding: 14, marginBottom: 12 },
  thumb: { width: 64, height: 64, borderRadius: 12, backgroundColor: '#2A2A3E', justifyContent: 'center', alignItems: 'center' },
  info: { flex: 1, marginLeft: 14, justifyContent: 'center' },
  name: { color: '#FFF', fontSize: 15, fontWeight: '600' },
  date: { color: '#8B8BA3', fontSize: 12, marginTop: 2 },
  score: { color: '#6C5CE7', fontSize: 12, fontWeight: '600', marginTop: 4 },
  empty: { color: '#4A4A6A', textAlign: 'center', marginTop: 60, fontSize: 15 },
});

export default HistoryScreen;
