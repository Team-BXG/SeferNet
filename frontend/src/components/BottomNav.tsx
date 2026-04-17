import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';

export default function BottomNav({ state, navigation }: any) {
  
  const isActive = (name: string) => {
    if (!state) return false;
    return state.routes[state.index].name === name;
  };

  const navigateTo = (name: string) => {
    if (navigation) {
      navigation.navigate(name);
    }
  };

  const getColor = (name: string) => isActive(name) ? '#007A5E' : '#9CA3AF';

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.tab} onPress={() => navigateTo('Feed')}>
        <Feather name="home" size={24} color={getColor('Feed')} />
        <Text style={[styles.tabText, isActive('Feed') && styles.activeText]}>Feed</Text>
      </TouchableOpacity>
      
      <TouchableOpacity style={styles.tab} onPress={() => navigateTo('Chats')}>
        <Feather name="message-square" size={24} color={getColor('Chats')} />
        <Text style={[styles.tabText, isActive('Chats') && styles.activeText]}>Chats</Text>
      </TouchableOpacity>
      
      <TouchableOpacity style={styles.tab}>
        <View style={styles.alertCircle}>
          <Feather name="alert-triangle" size={24} color="#9CA3AF" />
        </View>
      </TouchableOpacity>
      
      <TouchableOpacity style={styles.tab} onPress={() => navigateTo('Explore')}>
        <Feather name="map" size={24} color={getColor('Explore')} />
        <Text style={[styles.tabText, isActive('Explore') && styles.activeText]}>Explore</Text>
      </TouchableOpacity>
      
      <TouchableOpacity style={styles.tab} onPress={() => navigateTo('Me')}>
        <Feather name="user" size={24} color={getColor('Me')} />
        <Text style={[styles.tabText, isActive('Me') && styles.activeText]}>Me</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end', backgroundColor: '#fff', paddingVertical: 12, paddingBottom: Platform.OS === 'ios' ? 24 : 12, borderTopWidth: 1, borderTopColor: '#F3F4F6' },
  tab: { alignItems: 'center', justifyContent: 'center' },
  tabText: { fontSize: 10, color: '#9CA3AF', marginTop: 4, fontWeight: '600' },
  activeText: { color: '#007A5E', fontWeight: 'bold' },
  alertCircle: { marginBottom: 6 }
});
