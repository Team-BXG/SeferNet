import React from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';

export default function Header() {
  return (
    <View style={styles.container}>
      <View>
        <Text style={styles.subtitle}>NEIGHBORHOOD</Text>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Kebele 14</Text>
          <Text style={styles.location}>Bahir Dar</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity style={styles.bellButton}>
          <Feather name="bell" size={20} color="#111827" />
          <View style={styles.notificationDot} />
        </TouchableOpacity>
        <Image 
          source={{ uri: 'https://i.pravatar.cc/100?img=33' }} 
          style={styles.avatar} 
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  subtitle: { color: '#007A5E', fontSize: 10, fontWeight: 'bold', letterSpacing: 1, marginBottom: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline' },
  title: { fontSize: 24, fontWeight: '800', color: '#111827', marginRight: 6 },
  location: { fontSize: 14, color: '#9CA3AF', fontWeight: '500' },
  actions: { flexDirection: 'row', alignItems: 'center' },
  bellButton: {
    width: 40, height: 40,
    borderRadius: 20,
    borderWidth: 1, borderColor: '#F3F4F6',
    alignItems: 'center', justifyContent: 'center',
    marginRight: 12,
  },
  notificationDot: { position: 'absolute', top: 10, right: 10, width: 6, height: 6, borderRadius: 3, backgroundColor: '#EF4444' },
  avatar: { width: 44, height: 44, borderRadius: 22 },
});
