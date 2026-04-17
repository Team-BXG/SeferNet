import React from 'react';
import { View, Text, StyleSheet, Platform, TouchableOpacity } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';

export default function FloatingAIAction() {
  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.fab}>
        <Feather name="plus" size={28} color="#fff" />
      </TouchableOpacity>
      <View style={styles.aiBar}>
        <View style={styles.aiContent}>
          <Ionicons name="sparkles" size={20} color="#fff" style={styles.icon} />
          <View>
            <Text style={styles.aiTitle}>SeferNet AI</Text>
            <Text style={styles.aiPrompt}>"Is there water today?"</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.aiArrow}>
          <Feather name="arrow-right" size={18} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { position: 'absolute', bottom: 90, right: 16, alignItems: 'flex-end', width: '100%' },
  fab: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#007A5E', justifyContent: 'center', alignItems: 'center', marginBottom: -32, marginRight: 8, zIndex: 10, ...Platform.select({ ios: { shadowColor: '#007A5E', shadowOffset: { width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 8 }, android: { elevation: 6 }, default: { boxShadow: '0px 4px 12px rgba(0, 122, 94, 0.3)' }}) },
  aiBar: { flexDirection: 'row', backgroundColor: '#00614A', borderRadius: 20, padding: 12, paddingRight: 16, alignItems: 'center', justifyContent: 'space-between', width: '95%', alignSelf: 'flex-start', marginLeft: 16 },
  aiContent: { flexDirection: 'row', alignItems: 'center' },
  icon: { marginRight: 12 },
  aiTitle: { color: '#86EFAC', fontSize: 11, fontWeight: 'bold', marginBottom: 2 },
  aiPrompt: { color: '#fff', fontSize: 14, fontWeight: '600' },
  aiArrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }
});
