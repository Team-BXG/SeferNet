import { User, ChatThread } from '../types';

export const CURRENT_USER: User = {
  id: 'u1',
  name: 'Dawit Belay',
  avatarUrl: 'https://i.pravatar.cc/150?img=12', // using placeholder avatars
  verified: true,
  role: 'Resident',
  kebele: 'Kebele 14',
  stats: {
    posts: 12,
    reputation: 452
  }
};

export const CHAT_THREADS: ChatThread[] = [
  {
    id: 'c1',
    participant: { name: 'Kassa Tadesse', avatarUrl: '' },
    lastMessage: 'Did anyone see the garbage truck today?',
    timestamp: '10:30 AM',
    unreadCount: 2
  },
  {
    id: 'c2',
    participant: { name: 'Tigist Gebre', avatarUrl: '' },
    lastMessage: 'Selling fresh honey from Gojam.',
    timestamp: '09:15 AM'
  },
  {
    id: 'c3',
    participant: { name: 'Kebele Admin', avatarUrl: '' },
    lastMessage: 'Meeting scheduled for tomorrow at 4 PM.',
    timestamp: 'Yesterday'
  }
];

// Async mock functions to simulate real API delays
export const getUserProfile = async (): Promise<User> => {
  return new Promise((resolve) => setTimeout(() => resolve(CURRENT_USER), 300));
};

export const getChats = async (): Promise<ChatThread[]> => {
  return new Promise((resolve) => setTimeout(() => resolve(CHAT_THREADS), 300));
};
