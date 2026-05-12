import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, Dimensions, TouchableOpacity, FlatList, Animated } from 'react-native';

const { width, height } = Dimensions.get('window');

const slides = [
  { id: '1', title: 'Virtual Try-On', subtitle: 'Try clothes virtually before you buy', emoji: '👔', gradient: ['#6C5CE7', '#A29BFE'] },
  { id: '2', title: 'AI-Powered', subtitle: 'Advanced AI creates realistic try-on results in seconds', emoji: '🤖', gradient: ['#00B894', '#55EFC4'] },
  { id: '3', title: 'Shop Smarter', subtitle: 'Get recommendations from Flipkart, Myntra & Ajio', emoji: '🛒', gradient: ['#E17055', '#FAB1A0'] },
];

const OnboardingScreen = ({ navigation }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const flatListRef = useRef(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  const renderSlide = ({ item }) => (
    <View style={[styles.slide, { width }]}>
      <View style={styles.emojiContainer}>
        <Text style={styles.emoji}>{item.emoji}</Text>
      </View>
      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.subtitle}>{item.subtitle}</Text>
    </View>
  );

  const handleNext = () => {
    if (currentIndex < slides.length - 1) {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1 });
      setCurrentIndex(currentIndex + 1);
    } else {
      navigation.replace('Login');
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.skipBtn} onPress={() => navigation.replace('Login')}>
        <Text style={styles.skipText}>Skip</Text>
      </TouchableOpacity>

      <FlatList ref={flatListRef} data={slides} renderItem={renderSlide}
        keyExtractor={(item) => item.id} horizontal pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: false })}
        onMomentumScrollEnd={(e) => setCurrentIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
      />

      <View style={styles.pagination}>
        {slides.map((_, i) => (
          <View key={i} style={[styles.dot, currentIndex === i && styles.activeDot]} />
        ))}
      </View>

      <TouchableOpacity style={styles.nextBtn} onPress={handleNext} activeOpacity={0.8}>
        <Text style={styles.nextText}>{currentIndex === slides.length - 1 ? 'Get Started' : 'Next'}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A' },
  skipBtn: { position: 'absolute', top: 50, right: 20, zIndex: 10, padding: 10 },
  skipText: { color: '#A29BFE', fontSize: 16, fontWeight: '600' },
  slide: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 },
  emojiContainer: { width: 140, height: 140, borderRadius: 70, backgroundColor: '#1A1A2E',
    justifyContent: 'center', alignItems: 'center', marginBottom: 40,
    shadowColor: '#6C5CE7', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.5, shadowRadius: 20 },
  emoji: { fontSize: 64 },
  title: { fontSize: 32, fontWeight: 'bold', color: '#FFFFFF', textAlign: 'center', marginBottom: 16 },
  subtitle: { fontSize: 16, color: '#8B8BA3', textAlign: 'center', lineHeight: 24 },
  pagination: { flexDirection: 'row', justifyContent: 'center', marginBottom: 30 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#2A2A3E', marginHorizontal: 4 },
  activeDot: { width: 24, backgroundColor: '#6C5CE7' },
  nextBtn: { backgroundColor: '#6C5CE7', marginHorizontal: 40, paddingVertical: 16, borderRadius: 16,
    alignItems: 'center', marginBottom: 40 },
  nextText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
});

export default OnboardingScreen;
