import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Dashboard from '../screens/Dashboard';
import Chats from '../screens/Chats';
import Profile from '../screens/Profile';
import BottomNav from '../components/BottomNav';

const Tab = createBottomTabNavigator();

export default function MainAppTabs() {
  return (
    <Tab.Navigator
      tabBar={props => <BottomNav {...props} />}
      screenOptions={{ headerShown: false, animation: 'fade' }}
    >
      <Tab.Screen name="Feed" component={Dashboard} />
      <Tab.Screen name="Chats" component={Chats} />
      <Tab.Screen name="Explore" component={Dashboard} />
      <Tab.Screen name="Me" component={Profile} />
    </Tab.Navigator>
  );
}
