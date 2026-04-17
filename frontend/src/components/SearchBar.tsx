import React from 'react';
import { View, TextInput, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';

export default function SearchBar() {
  return (
    <View style={styles.container}>
      <View style={styles.searchBox}>
        <Feather name="search" size={20} color="#9CA3AF" style={styles.icon} />
        <TextInput 
          placeholder="Search updates, items, people..." 
          placeholderTextColor="#9CA3AF"
          style={styles.input}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff' },
  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F9FAFB', borderRadius: 16, borderWidth: 1, borderColor: '#F3F4F6', paddingHorizontal: 12, height: 48 },
  icon: { marginRight: 8 },
  input: { flex: 1, fontSize: 15, color: '#111827', outlineStyle: 'none' },
});
