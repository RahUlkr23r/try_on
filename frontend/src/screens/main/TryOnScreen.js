import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Animated, Easing, Alert } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { startTryOn, pollJobStatus, resetJob } from '../../store/slices/tryOnSlice';

const TryOnScreen = ({ navigation, route }) => {
  const dispatch = useDispatch();
  const { currentJob, jobStatus, result, error } = useSelector((s) => s.tryOn);
  const [selectedImage, setSelectedImage] = useState(null);
  const clothingItem = route.params?.clothingItem;
  const spinAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => { dispatch(resetJob()); }, []);

  useEffect(() => {
    let interval;
    if (jobStatus === 'processing' && currentJob?.jobId)
      interval = setInterval(() => dispatch(pollJobStatus(currentJob.jobId)), 2000);
    if (jobStatus === 'completed' && result) navigation.navigate('TryOnResult', { result });
    return () => clearInterval(interval);
  }, [jobStatus, currentJob]);

  useEffect(() => {
    if (jobStatus === 'processing')
      Animated.loop(Animated.timing(spinAnim, { toValue: 1, duration: 2000, easing: Easing.linear, useNativeDriver: true })).start();
    else spinAnim.setValue(0);
  }, [jobStatus]);

  const pickImage = (camera) => {
    const opts = { mediaType: 'photo', maxWidth: 1024, quality: 0.9 };
    (camera ? launchCamera : launchImageLibrary)(opts, (r) => {
      if (r.assets?.[0]) setSelectedImage(r.assets[0]);
    });
  };

  const handleTryOn = () => {
    if (!selectedImage) return Alert.alert('Error', 'Select a photo first');
    dispatch(startTryOn({ image: selectedImage, clothingId: clothingItem?.id || 'default' }));
  };

  if (jobStatus === 'processing' || jobStatus === 'uploading') {
    const spin = spinAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
    return (
      <View style={s.processingBox}>
        <Animated.Text style={[s.bigEmoji, { transform: [{ rotate: spin }] }]}>✨</Animated.Text>
        <Text style={s.procTitle}>AI Processing...</Text>
        <Text style={s.procSub}>Creating your virtual try-on</Text>
      </View>
    );
  }

  return (
    <View style={s.container}>
      <Text style={s.title}>Virtual Try-On</Text>
      {error && <Text style={s.err}>{error}</Text>}
      <TouchableOpacity style={s.photoArea} onPress={() => pickImage(false)}>
        {selectedImage ? <Image source={{ uri: selectedImage.uri }} style={s.photo} /> :
          <View style={s.placeholder}><Text style={{ fontSize: 48 }}>📷</Text>
            <Text style={s.phText}>Tap to select photo</Text></View>}
      </TouchableOpacity>
      <View style={s.row}>
        <TouchableOpacity style={s.actionBtn} onPress={() => pickImage(false)}>
          <Text style={s.actText}>🖼️ Gallery</Text></TouchableOpacity>
        <TouchableOpacity style={s.actionBtn} onPress={() => pickImage(true)}>
          <Text style={s.actText}>📸 Camera</Text></TouchableOpacity>
      </View>
      <TouchableOpacity style={s.clothCard} onPress={() => navigation.navigate('Catalog')}>
        <Text style={{ fontSize: 24 }}>👔</Text>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={s.clothName}>{clothingItem?.name || 'Select clothing'}</Text>
          <Text style={s.clothCat}>{clothingItem?.category || 'Tap to browse catalog'}</Text></View>
        <Text style={s.changeText}>Change →</Text>
      </TouchableOpacity>
      <TouchableOpacity style={[s.tryBtn, !selectedImage && { opacity: 0.4 }]} onPress={handleTryOn} disabled={!selectedImage}>
        <Text style={s.tryText}>✨ Start Try-On</Text></TouchableOpacity>
    </View>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A', paddingHorizontal: 20, paddingTop: 56 },
  title: { color: '#FFF', fontSize: 24, fontWeight: 'bold', marginBottom: 20 },
  err: { color: '#FF6474', marginBottom: 12 },
  photoArea: { height: 260, borderRadius: 20, overflow: 'hidden', backgroundColor: '#1A1A2E', borderWidth: 2, borderColor: '#2A2A3E', borderStyle: 'dashed' },
  photo: { width: '100%', height: '100%' },
  placeholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  phText: { color: '#8B8BA3', fontSize: 15, marginTop: 12 },
  row: { flexDirection: 'row', gap: 12, marginTop: 12 },
  actionBtn: { flex: 1, backgroundColor: '#1A1A2E', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  actText: { color: '#CCC', fontSize: 14, fontWeight: '600' },
  clothCard: { backgroundColor: '#1A1A2E', borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', marginTop: 20 },
  clothName: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  clothCat: { color: '#8B8BA3', fontSize: 12, marginTop: 2 },
  changeText: { color: '#6C5CE7', fontSize: 13, fontWeight: '600' },
  tryBtn: { backgroundColor: '#6C5CE7', paddingVertical: 16, borderRadius: 16, alignItems: 'center', marginTop: 24 },
  tryText: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  processingBox: { flex: 1, backgroundColor: '#0A0A1A', justifyContent: 'center', alignItems: 'center' },
  bigEmoji: { fontSize: 64, marginBottom: 24 },
  procTitle: { color: '#FFF', fontSize: 24, fontWeight: 'bold' },
  procSub: { color: '#8B8BA3', fontSize: 14, marginTop: 8 },
});

export default TryOnScreen;
