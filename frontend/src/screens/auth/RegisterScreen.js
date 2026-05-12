import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { registerUser, clearError } from '../../store/slices/authSlice';

const RegisterScreen = ({ navigation }) => {
  const dispatch = useDispatch();
  const { isLoading, error } = useSelector((state) => state.auth);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', confirmPassword: '' });

  const updateForm = (key, val) => setForm({ ...form, [key]: val });

  const handleRegister = () => {
    if (!form.firstName || !form.email || !form.password) {
      Alert.alert('Error', 'Please fill in all required fields'); return;
    }
    if (form.password.length < 8) { Alert.alert('Error', 'Password must be at least 8 characters'); return; }
    if (form.password !== form.confirmPassword) { Alert.alert('Error', 'Passwords do not match'); return; }
    dispatch(registerUser({ firstName: form.firstName, lastName: form.lastName, email: form.email.trim(), password: form.password }));
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Create Account</Text>
        <Text style={styles.subtitle}>Start your virtual try-on journey</Text>

        {error && <View style={styles.errorBanner}><Text style={styles.errorText}>{error}</Text></View>}

        <View style={styles.row}>
          <View style={styles.halfField}>
            <Text style={styles.label}>First Name *</Text>
            <TextInput style={styles.input} placeholder="Rahul" placeholderTextColor="#4A4A6A"
              value={form.firstName} onChangeText={(v) => updateForm('firstName', v)} />
          </View>
          <View style={styles.halfField}>
            <Text style={styles.label}>Last Name</Text>
            <TextInput style={styles.input} placeholder="Kumar" placeholderTextColor="#4A4A6A"
              value={form.lastName} onChangeText={(v) => updateForm('lastName', v)} />
          </View>
        </View>

        <Text style={styles.label}>Email *</Text>
        <TextInput style={styles.input} placeholder="your@email.com" placeholderTextColor="#4A4A6A"
          value={form.email} onChangeText={(v) => updateForm('email', v)}
          keyboardType="email-address" autoCapitalize="none" />

        <Text style={styles.label}>Password *</Text>
        <TextInput style={styles.input} placeholder="Min 8 characters" placeholderTextColor="#4A4A6A"
          value={form.password} onChangeText={(v) => updateForm('password', v)} secureTextEntry />

        <Text style={styles.label}>Confirm Password *</Text>
        <TextInput style={styles.input} placeholder="Re-enter password" placeholderTextColor="#4A4A6A"
          value={form.confirmPassword} onChangeText={(v) => updateForm('confirmPassword', v)} secureTextEntry />

        <TouchableOpacity style={[styles.registerBtn, isLoading && { opacity: 0.6 }]}
          onPress={handleRegister} disabled={isLoading} activeOpacity={0.8}>
          <Text style={styles.registerBtnText}>{isLoading ? 'Creating Account...' : 'Create Account'}</Text>
        </TouchableOpacity>

        <Text style={styles.terms}>By signing up, you agree to our{' '}
          <Text style={styles.link}>Terms of Service</Text> and <Text style={styles.link}>Privacy Policy</Text>
        </Text>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account? </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Login')}>
            <Text style={styles.loginLink}>Sign In</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A' },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 50, paddingBottom: 40 },
  backBtn: { marginBottom: 20 },
  backText: { color: '#6C5CE7', fontSize: 16, fontWeight: '600' },
  title: { fontSize: 28, fontWeight: 'bold', color: '#FFF', marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#8B8BA3', marginBottom: 30 },
  errorBanner: { backgroundColor: '#FF647420', borderRadius: 12, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: '#FF647450' },
  errorText: { color: '#FF6474', fontSize: 13 },
  row: { flexDirection: 'row', gap: 12 },
  halfField: { flex: 1 },
  label: { color: '#8B8BA3', fontSize: 13, fontWeight: '600', marginBottom: 8, marginTop: 16 },
  input: { backgroundColor: '#1A1A2E', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14,
    color: '#FFF', fontSize: 15, borderWidth: 1, borderColor: '#2A2A3E' },
  registerBtn: { backgroundColor: '#6C5CE7', paddingVertical: 16, borderRadius: 14, alignItems: 'center', marginTop: 30 },
  registerBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  terms: { color: '#4A4A6A', fontSize: 12, textAlign: 'center', marginTop: 20, lineHeight: 18 },
  link: { color: '#6C5CE7' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
  footerText: { color: '#8B8BA3', fontSize: 14 },
  loginLink: { color: '#6C5CE7', fontSize: 14, fontWeight: '700' },
});

export default RegisterScreen;
