import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import Header from '../components/Header';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorBanner,
  LoadingState,
  ModalShell,
  StatusBadge,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';
import { AuthorSummary, ChatCategory, ChatMessage, ChatThread } from '../types';

const CHAT_TABS: { key: 'ALL' | ChatCategory; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'GENERAL', label: 'General' },
  { key: 'MARKETPLACE', label: 'Marketplace' },
  { key: 'SECURITY', label: 'Security' },
  { key: 'LOST_FOUND', label: 'Lost & Found' },
  { key: 'COORDINATION', label: 'Coordination' },
  { key: 'SOCIAL', label: 'Social' },
];

export default function Chats({ route, navigation }: any) {
  const { user, lastWsEventTick } = useAuth();
  const [activeTab, setActiveTab] = useState<'ALL' | ChatCategory>('ALL');
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active thread modal
  const [selectedChat, setSelectedChat] = useState<ChatThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);

  // New chat modal
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [neighbors, setNeighbors] = useState<AuthorSummary[]>([]);
  const handledOpenConvIdsRef = useRef<Set<string>>(new Set());

  const loadChats = useCallback(async () => {
    setError(null);
    try {
      const list = await api.listChats(activeTab === 'ALL' ? undefined : activeTab);
      setChats(list);
      return list;
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Unable to load conversations.');
      return [];
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    loadChats();
  }, [loadChats, lastWsEventTick]);

  const openThread = useCallback(async (chat: ChatThread) => {
    setSelectedChat(chat);
    setThreadError(null);
    setLoadingMsgs(true);
    try {
      const list = await api.getMessages(chat.id);
      setMessages(list);
      setChats((prev) => prev.map((c) => (c.id === chat.id ? { ...c, unread_count: 0 } : c)));
    } catch (e: any) {
      setThreadError(e instanceof ApiError ? e.message : 'Could not load messages.');
    } finally {
      setLoadingMsgs(false);
    }
  }, []);

  useEffect(() => {
    if (route?.params?.initialCategory) {
      setActiveTab(route.params.initialCategory);
    }
  }, [route?.params?.initialCategory]);

  useEffect(() => {
    const targetId = route?.params?.openConversationId;
    if (!targetId || handledOpenConvIdsRef.current.has(targetId) || chats.length === 0) return;
    const match = chats.find((c) => c.id === targetId);
    if (match) {
      handledOpenConvIdsRef.current.add(targetId);
      navigation?.setParams?.({ openConversationId: undefined });
      openThread(match);
    }
  }, [route?.params?.openConversationId, chats, navigation, openThread]);

  useEffect(() => {
    if (selectedChat?.id && lastWsEventTick > 0) {
      api.getMessages(selectedChat.id).then(setMessages).catch(() => {});
    }
  }, [lastWsEventTick, selectedChat?.id]);

  const handleSend = async () => {
    if (!selectedChat || !draft.trim()) return;
    setThreadError(null);
    setSending(true);
    try {
      const sent = await api.sendMessage(selectedChat.id, draft.trim());
      setMessages((prev) => [...prev, sent]);
      setDraft('');
      await loadChats();
    } catch (e: any) {
      setThreadError(e instanceof ApiError ? e.message : 'Message could not be sent.');
    } finally {
      setSending(false);
    }
  };

  const handleBlock = async (chat: ChatThread) => {
    try {
      if (chat.is_blocked) {
        await api.unblockUser(chat.participant.id);
      } else {
        await api.blockUser(chat.participant.id, 'Blocked from conversation');
      }
      setSelectedChat((prev) => (prev ? { ...prev, is_blocked: !prev.is_blocked } : prev));
      await loadChats();
    } catch (e: any) {
      setThreadError(e instanceof ApiError ? e.message : 'Block update failed.');
    }
  };

  const openNewChatModal = async () => {
    setNewChatOpen(true);
    try {
      const list = await api.listNeighbors();
      setNeighbors(list);
    } catch {
      setNeighbors([]);
    }
  };

  const startConversationWith = async (neighbor: AuthorSummary) => {
    try {
      const conv = await api.openChat({
        recipient_id: neighbor.id,
        category: activeTab === 'ALL' ? 'GENERAL' : activeTab,
      });
      setNewChatOpen(false);
      await loadChats();
      await openThread(conv);
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Could not open conversation.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header onOpenProfile={() => navigation.navigate('Me')} />
      <View style={styles.container}>
        <View style={styles.tabsWrapper}>
          <View style={styles.topRow}>
            <Text style={styles.screenTitle}>Contextual Conversations</Text>
            <Button title="+ New Chat" variant="secondary" onPress={openNewChatModal} style={{ paddingVertical: 8 }} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsContainer}>
            {CHAT_TABS.map((tab) => (
              <Chip
                key={tab.key}
                testID={`chat-tab-${tab.key}`}
                label={tab.label}
                active={activeTab === tab.key}
                onPress={() => setActiveTab(tab.key)}
              />
            ))}
          </ScrollView>
        </View>

        <ScrollView contentContainerStyle={styles.chatList}>
          {error ? <ErrorBanner message={error} onRetry={loadChats} /> : null}
          {loading ? (
            <LoadingState message="Loading conversations..." />
          ) : chats.length === 0 ? (
            <EmptyState
              icon="message-square"
              title="No conversations in this category"
              subtitle="Start a conversation with a verified neighbor or inquire about a marketplace or lost-found item."
              actionLabel="Start New Chat"
              onAction={openNewChatModal}
            />
          ) : (
            chats.map((chat) => (
              <TouchableOpacity key={chat.id} style={styles.chatCard} onPress={() => openThread(chat)}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarInitial}>
                    {chat.participant.full_name.slice(0, 2).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.chatContent}>
                  <View style={styles.chatHeader}>
                    <Text style={styles.chatName} numberOfLines={1}>
                      {chat.participant.full_name}
                    </Text>
                    <Text style={styles.chatTime}>
                      {new Date(chat.last_message_at).toLocaleDateString()}
                    </Text>
                  </View>
                  <View style={styles.contextRow}>
                    <StatusBadge status="ACTIVE" labelOverride={chat.category} />
                    {chat.context_title ? (
                      <Text style={styles.contextLink} numberOfLines={1}>
                        Re: {chat.context_title}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.chatFooter}>
                    <Text style={styles.chatMessage} numberOfLines={1}>
                      {chat.is_blocked ? 'Blocked conversation' : chat.last_message || 'No messages yet'}
                    </Text>
                    {chat.unread_count > 0 ? (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadText}>{chat.unread_count}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </View>

      {/* Thread Detail Modal */}
      <ModalShell
        visible={Boolean(selectedChat)}
        title={selectedChat ? `Chat with ${selectedChat.participant.full_name}` : 'Chat'}
        onClose={() => {
          navigation?.setParams?.({ openConversationId: undefined });
          setSelectedChat(null);
        }}
      >
        {selectedChat ? (
          <>
            <View style={styles.threadHeaderBar}>
              <View style={{ flex: 1 }}>
                <StatusBadge status="ACTIVE" labelOverride={selectedChat.category} />
                {selectedChat.context_title ? (
                  <Text style={styles.contextBanner}>Context: {selectedChat.context_title}</Text>
                ) : null}
              </View>
              <Button
                title={selectedChat.is_blocked ? 'Unblock' : 'Block User'}
                variant={selectedChat.is_blocked ? 'secondary' : 'danger'}
                onPress={() => handleBlock(selectedChat)}
                style={{ paddingVertical: 7, paddingHorizontal: 12 }}
              />
            </View>

            {threadError ? <ErrorBanner message={threadError} /> : null}

            {loadingMsgs ? (
              <LoadingState message="Loading messages..." />
            ) : messages.length === 0 ? (
              <Text style={styles.emptyThread}>No messages yet. Send the first message below.</Text>
            ) : (
              <View style={{ gap: 8, marginBottom: 14 }}>
                {messages.map((m) => {
                  const mine = m.sender_id === user?.id;
                  return (
                    <View key={m.id} style={[styles.msgBubble, mine ? styles.msgMine : styles.msgTheirs]}>
                      <Text style={[styles.msgAuthor, mine && { color: COLORS.primaryMint }]}>
                        {mine ? 'You' : m.sender_name} • {new Date(m.created_at).toLocaleTimeString()}
                      </Text>
                      <Text style={[styles.msgText, mine && { color: '#FFFFFF' }]}>{m.body}</Text>
                    </View>
                  );
                })}
              </View>
            )}

            {selectedChat.is_blocked ? (
              <Text style={styles.blockedNotice}>
                Messaging is blocked between you and this user (BR-019).
              </Text>
            ) : (
              <View style={styles.composerRow}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="Write a message..."
                  placeholderTextColor={COLORS.textLight}
                  style={styles.msgInput}
                  onSubmitEditing={handleSend}
                />
                <Button title="Send" onPress={handleSend} loading={sending} />
              </View>
            )}
          </>
        ) : null}
      </ModalShell>

      {/* Start New Chat Modal */}
      <ModalShell visible={newChatOpen} title="Message a Verified Neighbor" onClose={() => setNewChatOpen(false)}>
        {neighbors.length === 0 ? (
          <EmptyState icon="users" title="No visible neighbors found" subtitle="Verified neighbors who allow directory visibility appear here." />
        ) : (
          <View style={{ gap: 10 }}>
            {neighbors.map((nb) => (
              <Card key={nb.id} style={{ padding: 12 }}>
                <View style={styles.rowBetween}>
                  <View>
                    <Text style={styles.chatName}>{nb.full_name}</Text>
                    <Text style={styles.contextLink}>{nb.role || 'RESIDENT'} • Verified</Text>
                  </View>
                  <Button title="Chat" variant="secondary" onPress={() => startConversationWith(nb)} />
                </View>
              </Card>
            ))}
          </View>
        )}
      </ModalShell>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.surface },
  container: { flex: 1, backgroundColor: COLORS.bg },
  tabsWrapper: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    paddingBottom: 12,
    paddingTop: 10,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 10,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  screenTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  tabsContainer: { paddingHorizontal: 16, gap: 8 },
  chatList: { padding: 16, paddingBottom: 32, gap: 10, maxWidth: 960, width: '100%', alignSelf: 'center' },
  chatCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: COLORS.primaryMint,
    marginRight: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { color: COLORS.primaryDark, fontWeight: '800', fontSize: 15 },
  chatContent: { flex: 1, justifyContent: 'center' },
  chatHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  chatName: { fontSize: 15, fontWeight: '800', color: COLORS.text, flex: 1, marginRight: 8 },
  chatTime: { fontSize: 11, color: COLORS.textLight },
  contextRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 5 },
  contextLink: { fontSize: 11, color: COLORS.primaryDark, fontWeight: '600', flex: 1 },
  chatFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chatMessage: { flex: 1, fontSize: 13, color: COLORS.textMuted, marginRight: 12 },
  unreadBadge: {
    backgroundColor: COLORS.primary,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  threadHeaderBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  contextBanner: { fontSize: 12, fontWeight: '700', color: COLORS.primaryDark, marginTop: 4 },
  emptyThread: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', paddingVertical: 20 },
  msgBubble: { padding: 12, borderRadius: RADII.lg, maxWidth: '85%' },
  msgMine: { alignSelf: 'flex-end', backgroundColor: COLORS.primary },
  msgTheirs: { alignSelf: 'flex-start', backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.border },
  msgAuthor: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted, marginBottom: 3 },
  msgText: { fontSize: 14, color: COLORS.text, lineHeight: 20 },
  blockedNotice: { fontSize: 13, color: COLORS.danger, fontWeight: '700', textAlign: 'center', paddingVertical: 12 },
  composerRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 6 },
  msgInput: {
    flex: 1,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
