import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Linking } from 'react-native';
import { paymentAPI } from '../../services/api';

const plans = [
  { slug: 'free', name: 'Free', price: 0, tryOns: 5, storage: '1 GB', features: ['5 try-ons/month', '1 GB storage', 'Basic catalog'], color: '#8B8BA3' },
  { slug: 'basic', name: 'Basic', price: 199, tryOns: 50, storage: '5 GB', features: ['50 try-ons/month', '5 GB storage', 'Custom uploads', 'Full catalog'], color: '#00B894', popular: false },
  { slug: 'pro', name: 'Pro', price: 499, tryOns: 500, storage: '20 GB', features: ['500 try-ons/month', '20 GB storage', 'Custom uploads', 'AI recommendations', 'Priority processing'], color: '#6C5CE7', popular: true },
  { slug: 'enterprise', name: 'Enterprise', price: 2999, tryOns: 'Unlimited', storage: '100 GB', features: ['Unlimited try-ons', '100 GB storage', 'API access', 'Dedicated support', 'Custom branding'], color: '#E17055' },
];

const SubscriptionScreen = ({ navigation }) => {
  const handleSubscribe = async (plan) => {
    if (plan.slug === 'free') return;
    try {
      const res = await paymentAPI.createOrder(plan.slug);
      const order = res.data.data;
      Alert.alert('Razorpay', `Order created: ₹${order.amount / 100}\nOrder ID: ${order.razorpayOrderId}\n\nIn production, Razorpay checkout opens here.`);
    } catch (e) { Alert.alert('Error', 'Payment initialization failed'); }
  };

  return (
    <ScrollView style={s.container}>
      <TouchableOpacity onPress={() => navigation.goBack()}><Text style={s.back}>← Back</Text></TouchableOpacity>
      <Text style={s.title}>Choose Your Plan</Text>
      <Text style={s.subtitle}>Unlock the full try-on experience</Text>
      {plans.map((plan) => (
        <View key={plan.slug} style={[s.card, plan.popular && s.cardPopular]}>
          {plan.popular && <View style={s.popularBadge}><Text style={s.popularText}>MOST POPULAR</Text></View>}
          <View style={s.cardHeader}>
            <Text style={[s.planName, { color: plan.color }]}>{plan.name}</Text>
            <View style={s.priceRow}><Text style={s.price}>₹{plan.price}</Text><Text style={s.period}>/month</Text></View>
          </View>
          {plan.features.map((f, i) => (
            <View key={i} style={s.featureRow}><Text style={s.check}>✓</Text><Text style={s.featureText}>{f}</Text></View>
          ))}
          <TouchableOpacity style={[s.subBtn, { backgroundColor: plan.color }]} onPress={() => handleSubscribe(plan)}>
            <Text style={s.subBtnText}>{plan.slug === 'free' ? 'Current Plan' : 'Subscribe'}</Text></TouchableOpacity>
        </View>
      ))}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A', paddingHorizontal: 20, paddingTop: 56 },
  back: { color: '#6C5CE7', fontSize: 16, fontWeight: '600', marginBottom: 16 },
  title: { color: '#FFF', fontSize: 26, fontWeight: 'bold' },
  subtitle: { color: '#8B8BA3', fontSize: 14, marginTop: 4, marginBottom: 24 },
  card: { backgroundColor: '#1A1A2E', borderRadius: 20, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: '#2A2A3E' },
  cardPopular: { borderColor: '#6C5CE7', borderWidth: 2 },
  popularBadge: { position: 'absolute', top: -12, right: 20, backgroundColor: '#6C5CE7', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 },
  popularText: { color: '#FFF', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  planName: { fontSize: 20, fontWeight: 'bold' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline' },
  price: { color: '#FFF', fontSize: 28, fontWeight: 'bold' },
  period: { color: '#8B8BA3', fontSize: 13, marginLeft: 2 },
  featureRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 4 },
  check: { color: '#6C5CE7', fontSize: 14, marginRight: 10 },
  featureText: { color: '#CCC', fontSize: 14 },
  subBtn: { paddingVertical: 14, borderRadius: 14, alignItems: 'center', marginTop: 16 },
  subBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});

export default SubscriptionScreen;
