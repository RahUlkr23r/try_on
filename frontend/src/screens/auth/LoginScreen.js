import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Alert } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { loginUser, clearError } from '../../store/slices/authSlice';

const LoginScreen = ({ navigation }) => {
  const dispatch = useDispatch();
  const { isLoading, error } = useSelector((state) => state.auth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    dispatch(loginUser({ email: email.trim(), password }));
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.logo}>✨</Text>
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>Sign in to continue your try-on experience</Text>
        </View>

        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={() => dispatch(clearError())}><Text style={styles.dismissText}>✕</Text></TouchableOpacity>
          </View>
        )}

        <View style={styles.form}>
          <Text style={styles.label}>Email</Text>
          <TextInput style={styles.input} placeholder="your@email.com" placeholderTextColor="#4A4A6A"
            value={email} onChangeText={setEmail} keyboardType="email-address"
            autoCapitalize="none" autoCorrect={false} />

          <Text style={styles.label}>Password</Text>
          <View style={styles.passwordContainer}>
            <TextInput style={styles.passwordInput} placeholder="Enter password" placeholderTextColor="#4A4A6A"
              value={password} onChangeText={setPassword} secureTextEntry={!showPassword} />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
              <Text style={styles.eyeText}>{showPassword ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.forgotBtn}>
            <Text style={styles.forgotText}>Forgot Password?</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.loginBtn, isLoading && styles.loginBtnDisabled]}
            onPress={handleLogin} disabled={isLoading} activeOpacity={0.8}>
            <Text style={styles.loginBtnText}>{isLoading ? 'Signing in...' : 'Sign In'}</Text>
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or continue with</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.socialRow}>
            <TouchableOpacity style={styles.socialBtn}><Text style={styles.socialEmoji}>G</Text></TouchableOpacity>
            <TouchableOpacity style={styles.socialBtn}><Text style={styles.socialEmoji}>f</Text></TouchableOpacity>
            <TouchableOpacity style={styles.socialBtn}><Text style={styles.socialEmoji}>🍎</Text></TouchableOpacity>
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Don't have an account? </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Register')}>
            <Text style={styles.registerLink}>Sign Up</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A' },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 60 },
  header: { alignItems: 'center', marginBottom: 40 },
  logo: { fontSize: 48, marginBottom: 16 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#FFF', marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#8B8BA3', textAlign: 'center' },
  errorBanner: { backgroundColor: '#FF647420', borderRadius: 12, padding: 12, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, borderWidth: 1, borderColor: '#FF647450' },
  errorText: { color: '#FF6474', fontSize: 13, flex: 1 },
  dismissText: { color: '#FF6474', fontSize: 16, paddingLeft: 12 },
  form: {},
  label: { color: '#8B8BA3', fontSize: 13, fontWeight: '600', marginBottom: 8, marginTop: 16 },
  input: { backgroundColor: '#1A1A2E', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14,
    color: '#FFF', fontSize: 15, borderWidth: 1, borderColor: '#2A2A3E' },
  passwordContainer: { flexDirection: 'row', backgroundColor: '#1A1A2E', borderRadius: 14, borderWidth: 1, borderColor: '#2A2A3E' },
  passwordInput: { flex: 1, paddingHorizontal: 16, paddingVertical: 14, color: '#FFF', fontSize: 15 },
  eyeBtn: { justifyContent: 'center', paddingHorizontal: 14 },
  eyeText: { fontSize: 18 },
  forgotBtn: { alignSelf: 'flex-end', marginTop: 12 },
  forgotText: { color: '#6C5CE7', fontSize: 13, fontWeight: '600' },
  loginBtn: { backgroundColor: '#6C5CE7', paddingVertical: 16, borderRadius: 14, alignItems: 'center', marginTop: 24 },
  loginBtnDisabled: { opacity: 0.6 },
  loginBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 24 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#2A2A3E' },
  dividerText: { color: '#4A4A6A', fontSize: 12, marginHorizontal: 12 },
  socialRow: { flexDirection: 'row', justifyContent: 'center', gap: 16 },
  socialBtn: { width: 56, height: 56, borderRadius: 14, backgroundColor: '#1A1A2E', justifyContent: 'center',
    alignItems: 'center', borderWidth: 1, borderColor: '#2A2A3E' },
  socialEmoji: { fontSize: 22, color: '#FFF', fontWeight: 'bold' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 30, marginBottom: 40 },
  footerText: { color: '#8B8BA3', fontSize: 14 },
  registerLink: { color: '#6C5CE7', fontSize: 14, fontWeight: '700' },
});

export default LoginScreen;
