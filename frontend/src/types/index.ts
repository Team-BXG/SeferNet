export interface User {
  id: string;
  name: string;
  avatarUrl: string;
  verified: boolean;
  role: string;
  kebele: string;
  stats: {
    posts: number;
    reputation: number;
  };
}

export interface ChatThread {
  id: string;
  participant: Pick<User, 'name' | 'avatarUrl'>;
  lastMessage: string;
  timestamp: string;
  unreadCount?: number;
}
