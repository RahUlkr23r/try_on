import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, Alert } from 'react-native';
import { useAuth } from '../../context/AuthContext';

const SettingsScreen = ({ navigation }) => {
  const { logout } = useAuth();
  const [settings, setSettings] = useState({
    pushNotifications: true, emailNotifications: true, darkMode: true, analytics: true, autoSave: true,
  });

  const toggle = (key) => setSettings({ ...settings, [key]: !settings[key] });

  return (
    <ScrollView style={s.container}>
      <TouchableOpacity onPress={() => navigation.goBack()}><Text style={s.back}>← Back</Text></TouchableOpacity>
      <Text style={s.title}>Settings</Text>

      <Text style={s.sectionTitle}>Notifications</Text>
      {[['pushNotifications', 'Push Notifications'], ['emailNotifications', 'Email Notifications']].map(([k, l]) => (
        <View key={k} style={s.settingRow}><Text style={s.settingLabel}>{l}</Text>
          <Switch value={settings[k]} onValueChange={() => toggle(k)} trackColor={{ true: '#6C5CE7' }} /></View>
      ))}

      <Text style={s.sectionTitle}>Preferences</Text>
      {[['darkMode', 'Dark Mode'], ['analytics', 'Allow Analytics'], ['autoSave', 'Auto-Save Results']].map(([k, l]) => (
        <View key={k} style={s.settingRow}><Text style={s.settingLabel}>{l}</Text>
          <Switch value={settings[k]} onValueChange={() => toggle(k)} trackColor={{ true: '#6C5CE7' }} /></View>
      ))}

      <Text style={s.sectionTitle}>About</Text>
      {['Privacy Policy', 'Terms of Service', 'Rate App', 'Contact Support'].map((label, i) => (
        <TouchableOpacity key={i} style={s.menuItem}>
          <Text style={s.menuText}>{label}</Text><Text style={s.menuArrow}>→</Text></TouchableOpacity>
      ))}

      <Text style={s.version}>Version 1.0.0</Text>

      <TouchableOpacity style={s.deleteBtn} onPress={() => Alert.alert('Delete Account', 'Are you sure?', [
        { text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => logout() }
      ])}>
        <Text style={s.deleteText}>Delete Account</Text></TouchableOpacity>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A1A', paddingHorizontal: 20, paddingTop: 56 },
  back: { color: '#6C5CE7', fontSize: 16, fontWeight: '600', marginBottom: 16 },
  title: { color: '#FFF', fontSize: 24, fontWeight: 'bold', marginBottom: 24 },
  sectionTitle: { color: '#8B8BA3', fontSize: 13, fontWeight: '600', marginTop: 24, marginBottom: 12, textTransform: 'uppercase', letterSpacing: 1 },
  settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1A1A2E', borderRadius: 14, padding: 16, marginBottom: 8 },
  settingLabel: { color: '#FFF', fontSize: 15 },
  menuItem: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#1A1A2E', borderRadius: 14, padding: 16, marginBottom: 8 },
  menuText: { color: '#FFF', fontSize: 15 }, menuArrow: { color: '#4A4A6A' },
  version: { color: '#4A4A6A', textAlign: 'center', marginTop: 24, fontSize: 13 },
  deleteBtn: { borderWidth: 1, borderColor: '#FF647450', paddingVertical: 14, borderRadius: 14, alignItems: 'center', marginTop: 20 },
  deleteText: { color: '#FF6474', fontSize: 14, fontWeight: '600' },
});

export default SettingsScreen;
