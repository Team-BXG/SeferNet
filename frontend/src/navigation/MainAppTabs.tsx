import React, { useState } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import BottomNav from '../components/BottomNav';
import SafetyAlertModal from '../components/SafetyAlertModal';
import Chats from '../screens/Chats';
import CoordinationHubScreen from '../screens/CoordinationHubScreen';
import Dashboard from '../screens/Dashboard';
import ExploreScreen from '../screens/ExploreScreen';
import Profile from '../screens/Profile';

const Tab = createBottomTabNavigator();

export default function MainAppTabs() {
  const [globalSafetyOpen, setGlobalSafetyOpen] = useState(false);

  return (
    <>
      <Tab.Navigator
        id="MainTabs"
        tabBar={(props) => <BottomNav {...props} onPressSafetyAlert={() => setGlobalSafetyOpen(true)} />}
        screenOptions={{ headerShown: false, animation: 'none' }}
      >
        <Tab.Screen name="Feed" component={Dashboard} />
        <Tab.Screen name="Explore" component={ExploreScreen} />
        <Tab.Screen name="Coordination" component={CoordinationHubScreen} />
        <Tab.Screen name="Chats" component={Chats} />
        <Tab.Screen name="Me" component={Profile} />
      </Tab.Navigator>

      <SafetyAlertModal
        visible={globalSafetyOpen}
        onClose={() => setGlobalSafetyOpen(false)}
      />
    </>
  );
}
