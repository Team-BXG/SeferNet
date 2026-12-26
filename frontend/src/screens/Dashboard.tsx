import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import FloatingAIAction from '../components/FloatingAIAction';
import Header from '../components/Header';
import SafetyAlertModal from '../components/SafetyAlertModal';
import SearchBar from '../components/SearchBar';
import TrendingSection from '../components/TrendingSection';
import UpdateCard from '../components/UpdateCard';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorBanner,
  InputField,
  LoadingState,
  ModalShell,
  StatusBadge,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { api, ApiError } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';
import {
  CommentItem,
  CommunityEvent,
  CommunityPost,
  CoordinationNotice,
  PostCategory,
  SafetyReport,
  TrendingTopic,
} from '../types';

const CATEGORIES: { key: PostCategory | 'ALL'; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'UTILITIES_INFRASTRUCTURE', label: 'Utilities & Roads' },
  { key: 'COMMUNITY_ACTIVITIES', label: 'Activities' },
  { key: 'PUBLIC_SAFETY', label: 'Safety' },
  { key: 'LOCAL_SERVICES', label: 'Services' },
  { key: 'CULTURAL_MUTUAL_AID', label: 'Cultural' },
  { key: 'GENERAL', label: 'General' },
];

export default function Dashboard({ navigation }: any) {
  const { user, activeMembership, language, role } = useAuth();
  const [sort, setSort] = useState<'recent' | 'hot'>('recent');
  const [category, setCategory] = useState<PostCategory | 'ALL'>('ALL');
  const [officialOnly, setOfficialOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [trending, setTrending] = useState<TrendingTopic[]>([]);
  const [activeAlerts, setActiveAlerts] = useState<SafetyReport[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<CommunityEvent[]>([]);
  const [coordHighlights, setCoordHighlights] = useState<CoordinationNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<CommunityPost | null>(null);
  const [postCategory, setPostCategory] = useState<PostCategory>('GENERAL');
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [isOfficial, setIsOfficial] = useState(false);
  const [savingPost, setSavingPost] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Detail & comments modal
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);

  // Report modal
  const [reportTargetPost, setReportTargetPost] = useState<CommunityPost | null>(null);
  const [reportReason, setReportReason] = useState('MISINFORMATION');
  const [reportDetails, setReportDetails] = useState('');

  const isAdmin = role === 'NEIGHBORHOOD_ADMIN' || role === 'SYSTEM_ADMIN';

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      const [postsRes, trendingRes, alertsRes, eventsRes, coordRes] = await Promise.all([
        api.listPosts({
          sort,
          category: category === 'ALL' ? undefined : category,
          official_only: officialOnly,
          page_size: 20,
        }),
        api.getTrending(),
        api.listSafetyAlerts({ lifecycle_status: 'ACTIVE' }),
        api.listEvents(),
        api.listCoordination({ page: 1 }),
      ]);
      setPosts(postsRes.items);
      setTrending(trendingRes);
      setActiveAlerts(alertsRes.items.slice(0, 2));
      setUpcomingEvents(eventsRes.items.filter((e) => e.status === 'SCHEDULED').slice(0, 2));
      setCoordHighlights(coordRes.items.slice(0, 2));
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Could not load neighborhood dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sort, category, officialOnly, activeMembership?.neighborhood_id]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const openCreatePost = () => {
    setEditingPost(null);
    setPostCategory('GENERAL');
    setPostTitle('');
    setPostBody('');
    setIsOfficial(false);
    setFormError(null);
    setComposerOpen(true);
  };

  const openEditPost = (p: CommunityPost) => {
    setSelectedPost(null);
    setEditingPost(p);
    setPostCategory(p.category);
    setPostTitle(p.title);
    setPostBody(p.body);
    setIsOfficial(p.is_official);
    setFormError(null);
    setComposerOpen(true);
  };

  const handleSavePost = async () => {
    setFormError(null);
    if (postTitle.trim().length < 3 || postBody.trim().length < 5) {
      setFormError('Title (min 3 chars) and details (min 5 chars) are required.');
      return;
    }
    setSavingPost(true);
    try {
      if (editingPost) {
        await api.updatePost(editingPost.id, {
          category: postCategory,
          title: postTitle.trim(),
          body: postBody.trim(),
        });
      } else {
        await api.createPost({
          category: postCategory,
          title: postTitle.trim(),
          body: postBody.trim(),
          is_official: isAdmin && isOfficial,
        });
      }
      setComposerOpen(false);
      await loadDashboard();
    } catch (e: any) {
      setFormError(e instanceof ApiError ? e.message : 'Failed to save update.');
    } finally {
      setSavingPost(false);
    }
  };

  const openPostDetail = async (post: CommunityPost) => {
    setSelectedPost(post);
    setLoadingComments(true);
    try {
      const list = await api.listComments(post.id);
      setComments(list);
    } catch {
      setComments([]);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleAddComment = async () => {
    if (!selectedPost || !commentText.trim()) return;
    try {
      const created = await api.addComment(selectedPost.id, commentText.trim());
      setComments((prev) => [...prev, created]);
      setCommentText('');
      setPosts((prev) =>
        prev.map((p) => (p.id === selectedPost.id ? { ...p, comment_count: p.comment_count + 1 } : p))
      );
      setSelectedPost((prev) => (prev ? { ...prev, comment_count: prev.comment_count + 1 } : prev));
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Unable to add comment.');
    }
  };

  const handleToggleReaction = async (post: CommunityPost) => {
    try {
      const res = await api.toggleReaction(post.id, 'HELPFUL');
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id ? { ...p, user_reacted: res.reacted, reaction_count: res.reaction_count } : p
        )
      );
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Reaction failed.');
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await api.deletePost(postId);
      setSelectedPost(null);
      await loadDashboard();
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Could not delete post.');
    }
  };

  const handleSubmitReport = async () => {
    if (!reportTargetPost) return;
    try {
      await api.submitReport({
        target_type: 'POST',
        target_id: reportTargetPost.id,
        reason: reportReason,
        details: reportDetails.trim() || undefined,
      });
      setReportTargetPost(null);
      setReportDetails('');
    } catch (e: any) {
      setFormError(e instanceof ApiError ? e.message : 'Report submission failed.');
    }
  };

  const handleSearchSubmit = () => {
    if (searchQuery.trim().length >= 2) {
      navigation.navigate('Explore', { initialQuery: searchQuery.trim(), initialTab: 'search' });
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <Header
          onOpenProfile={() => navigation.navigate('Me')}
          onNavigateTarget={(targetType) => {
            if (targetType === 'CONVERSATION') navigation.navigate('Chats');
            else if (targetType === 'COORDINATION') navigation.navigate('Coordination');
            else if (targetType === 'SAFETY' || targetType === 'MARKETPLACE' || targetType === 'LOST_FOUND')
              navigation.navigate('Explore');
          }}
        />

        <ScrollView
          style={styles.scrollView}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadDashboard();
              }}
            />
          }
        >
          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmit={handleSearchSubmit}
          />

          {/* Neighborhood Quick Service Center */}
          <View style={styles.servicesSection}>
            <Text style={styles.sectionTitle}>{t(language, 'quickServices')}</Text>
            <View style={styles.servicesGrid}>
              {[
                { label: 'Official Notices', icon: 'shield', color: COLORS.primary, onPress: () => setOfficialOnly((v) => !v) },
                { label: 'Safety Alerts', icon: 'alert-triangle', color: COLORS.danger, onPress: () => navigation.navigate('Explore', { initialTab: 'safety' }) },
                { label: 'Edir & Ekub Hub', icon: 'users', color: COLORS.purple, onPress: () => navigation.navigate('Coordination') },
                { label: 'Lost & Found', icon: 'search', color: COLORS.warning, onPress: () => navigation.navigate('Explore', { initialTab: 'lost_found' }) },
                { label: 'Marketplace', icon: 'shopping-bag', color: COLORS.info, onPress: () => navigation.navigate('Explore', { initialTab: 'marketplace' }) },
                { label: 'Events', icon: 'calendar', color: COLORS.success, onPress: () => navigation.navigate('Explore', { initialTab: 'events' }) },
              ].map((svc) => (
                <TouchableOpacity key={svc.label} style={styles.serviceTile} onPress={svc.onPress}>
                  <View style={[styles.serviceIconBox, { backgroundColor: `${svc.color}15` }]}>
                    <Feather name={svc.icon as any} size={18} color={svc.color} />
                  </View>
                  <Text style={styles.serviceLabel} numberOfLines={2}>
                    {svc.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Active Safety Status Banner */}
          {activeAlerts.length > 0 ? (
            <View style={styles.sectionPad}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Active Safety Advisories</Text>
                <TouchableOpacity onPress={() => navigation.navigate('Explore', { initialTab: 'safety' })}>
                  <Text style={styles.linkAction}>ALL ALERTS</Text>
                </TouchableOpacity>
              </View>
              {activeAlerts.map((alert) => (
                <TouchableOpacity
                  key={alert.id}
                  style={styles.safetyStrip}
                  onPress={() => navigation.navigate('Explore', { initialTab: 'safety' })}
                >
                  <Feather name="alert-triangle" size={18} color={COLORS.danger} style={{ marginRight: 10 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.safetyTitle} numberOfLines={1}>
                      {alert.title}
                    </Text>
                    <Text style={styles.safetyMeta} numberOfLines={1}>
                      {alert.area_text} • {alert.severity}
                    </Text>
                  </View>
                  <StatusBadge status={alert.verification_status} />
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          <TrendingSection
            topics={trending}
            onSelectTopic={(topic) => {
              const found = posts.find((p) => p.id === topic.post_id);
              if (found) openPostDetail(found);
              else navigation.navigate('Explore', { initialQuery: topic.title, initialTab: 'search' });
            }}
            onViewAll={() => navigation.navigate('Explore', { initialTab: 'search' })}
          />

          {/* Edir/Ekub & Upcoming Events Snapshot */}
          {(coordHighlights.length > 0 || upcomingEvents.length > 0) ? (
            <View style={styles.sectionPad}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Upcoming Coordination & Events</Text>
                <TouchableOpacity onPress={() => navigation.navigate('Coordination')}>
                  <Text style={styles.linkAction}>OPEN HUB</Text>
                </TouchableOpacity>
              </View>
              <View style={{ gap: 8 }}>
                {coordHighlights.map((c) => (
                  <TouchableOpacity key={c.id} onPress={() => navigation.navigate('Coordination')}>
                    <Card style={{ padding: 14 }}>
                      <View style={styles.rowBetween}>
                        <StatusBadge status="ACTIVE" labelOverride={c.category.replace(/_/g, ' ')} />
                        <Text style={styles.metaSmall}>{c.venue_area}</Text>
                      </View>
                      <Text style={styles.compactTitle}>{c.title}</Text>
                    </Card>
                  </TouchableOpacity>
                ))}
                {upcomingEvents.map((ev) => (
                  <TouchableOpacity key={ev.id} onPress={() => navigation.navigate('Explore', { initialTab: 'events' })}>
                    <Card style={{ padding: 14 }}>
                      <View style={styles.rowBetween}>
                        <StatusBadge status={ev.status} labelOverride={`EVENT • ${ev.category}`} />
                        <Text style={styles.metaSmall}>{new Date(ev.start_at).toLocaleDateString()}</Text>
                      </View>
                      <Text style={styles.compactTitle}>{ev.title}</Text>
                    </Card>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}

          {/* Categorized Neighborhood Feed */}
          <View style={styles.sectionPad}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{t(language, 'recentUpdates')}</Text>
              <View style={styles.sortPillRow}>
                <TouchableOpacity
                  style={[styles.sortPill, sort === 'recent' && styles.sortPillActive]}
                  onPress={() => setSort('recent')}
                >
                  <Text style={[styles.sortText, sort === 'recent' && styles.sortTextActive]}>
                    {t(language, 'recent')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.sortPill, sort === 'hot' && styles.sortPillActive]}
                  onPress={() => setSort('hot')}
                >
                  <Text style={[styles.sortText, sort === 'hot' && styles.sortTextActive]}>
                    {t(language, 'hot')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
              <Chip
                label="Official Only"
                active={officialOnly}
                onPress={() => setOfficialOnly((v) => !v)}
              />
              {CATEGORIES.map((c) => (
                <Chip
                  key={c.key}
                  label={c.label}
                  active={category === c.key}
                  onPress={() => setCategory(c.key)}
                />
              ))}
            </ScrollView>

            {error ? <ErrorBanner message={error} onRetry={loadDashboard} /> : null}

            {loading ? (
              <LoadingState />
            ) : posts.length === 0 ? (
              <EmptyState
                icon="file-text"
                title={t(language, 'noData')}
                subtitle="Try clearing filters or publish the first neighborhood update."
                actionLabel="Create Update"
                onAction={openCreatePost}
              />
            ) : (
              posts.map((post) => (
                <UpdateCard
                  key={post.id}
                  post={post}
                  onOpenDetail={openPostDetail}
                  onToggleReaction={handleToggleReaction}
                  onReport={(p) => {
                    setFormError(null);
                    setReportTargetPost(p);
                  }}
                />
              ))
            )}
          </View>
        </ScrollView>

        <FloatingAIAction
          onSelectQuickAction={(action) => {
            if (action === 'post') openCreatePost();
            else if (action === 'safety') setSafetyModalOpen(true);
            else if (action === 'lost_found') navigation.navigate('Explore', { initialTab: 'lost_found', openCreate: true });
            else if (action === 'listing') navigation.navigate('Explore', { initialTab: 'marketplace', openCreate: true });
            else if (action === 'event') navigation.navigate('Explore', { initialTab: 'events', openCreate: true });
          }}
        />

        <SafetyAlertModal
          visible={safetyModalOpen}
          onClose={() => setSafetyModalOpen(false)}
          onSubmitted={loadDashboard}
        />

        {/* Create / Edit Post Modal */}
        <ModalShell
          visible={composerOpen}
          title={editingPost ? 'Edit Neighborhood Update' : 'Publish Neighborhood Update'}
          onClose={() => setComposerOpen(false)}
        >
          {formError ? <ErrorBanner message={formError} /> : null}
          <Text style={styles.fieldLbl}>Category</Text>
          <View style={styles.chipWrap}>
            {CATEGORIES.filter((c) => c.key !== 'ALL').map((c) => (
              <Chip
                key={c.key}
                label={c.label}
                active={postCategory === c.key}
                onPress={() => setPostCategory(c.key as PostCategory)}
              />
            ))}
          </View>
          <InputField label="Title *" value={postTitle} onChangeText={setPostTitle} placeholder="Clear summary headline" />
          <InputField
            label="Details *"
            value={postBody}
            onChangeText={setPostBody}
            placeholder="Share verified neighborhood details..."
            multiline
          />
          {isAdmin && !editingPost ? (
            <TouchableOpacity
              style={styles.officialToggle}
              onPress={() => setIsOfficial((v) => !v)}
            >
              <Feather name={isOfficial ? 'check-square' : 'square'} size={18} color={COLORS.primary} />
              <Text style={styles.officialToggleText}>Publish as Official Kebele Announcement</Text>
            </TouchableOpacity>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Cancel" variant="ghost" onPress={() => setComposerOpen(false)} style={{ flex: 1 }} />
            <Button
              title={editingPost ? 'Save Changes' : 'Publish'}
              onPress={handleSavePost}
              loading={savingPost}
              style={{ flex: 2 }}
            />
          </View>
        </ModalShell>

        {/* Post Detail & Comments Modal */}
        <ModalShell
          visible={Boolean(selectedPost)}
          title={selectedPost?.title || 'Update Details'}
          onClose={() => setSelectedPost(null)}
        >
          {selectedPost ? (
            <>
              <View style={styles.rowBetween}>
                <Text style={styles.detailAuthor}>{selectedPost.author.full_name}</Text>
                <StatusBadge
                  status={selectedPost.is_official ? 'APPROVED' : 'ACTIVE'}
                  labelOverride={selectedPost.is_official ? 'Official Kebele' : selectedPost.category.replace(/_/g, ' ')}
                />
              </View>
              <Text style={styles.detailMeta}>
                {new Date(selectedPost.created_at).toLocaleString()}
              </Text>
              <Text style={styles.detailBody}>{selectedPost.body}</Text>

              {selectedPost.author.id === user?.id ? (
                <View style={styles.ownerActions}>
                  <Button title="Edit" variant="secondary" icon="edit-2" onPress={() => openEditPost(selectedPost)} style={{ flex: 1 }} />
                  <Button title="Delete" variant="danger" icon="trash-2" onPress={() => handleDeletePost(selectedPost.id)} style={{ flex: 1 }} />
                </View>
              ) : null}

              <Text style={styles.commentsHeading}>Neighbor Notes ({comments.length})</Text>
              {loadingComments ? (
                <LoadingState message="Loading notes..." />
              ) : comments.length === 0 ? (
                <Text style={styles.noComments}>No notes yet.</Text>
              ) : (
                <View style={{ gap: 8, marginBottom: 14 }}>
                  {comments.map((c) => (
                    <View key={c.id} style={styles.commentBox}>
                      <Text style={styles.commentAuthor}>
                        {c.author.full_name} • {new Date(c.created_at).toLocaleTimeString()}
                      </Text>
                      <Text style={styles.commentBody}>{c.body}</Text>
                    </View>
                  ))}
                </View>
              )}
              <InputField
                label="Add a neighbor note"
                value={commentText}
                onChangeText={setCommentText}
                placeholder="Write a helpful note..."
              />
              <Button title="Post Note" onPress={handleAddComment} />
            </>
          ) : null}
        </ModalShell>

        {/* Report Content Modal */}
        <ModalShell
          visible={Boolean(reportTargetPost)}
          title="Report Inappropriate Content"
          onClose={() => setReportTargetPost(null)}
        >
          {formError ? <ErrorBanner message={formError} /> : null}
          <Text style={styles.fieldLbl}>Reason</Text>
          <View style={styles.chipWrap}>
            {['MISINFORMATION', 'HARASSMENT', 'SPAM', 'PRIVACY_EXPOSURE', 'OTHER'].map((r) => (
              <Chip key={r} label={r.replace(/_/g, ' ')} active={reportReason === r} onPress={() => setReportReason(r)} />
            ))}
          </View>
          <InputField
            label="Additional Details (Optional)"
            value={reportDetails}
            onChangeText={setReportDetails}
            placeholder="Explain why moderators should review this post..."
            multiline
          />
          <Button title="Submit Report" variant="danger" onPress={handleSubmitReport} />
        </ModalShell>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.surface },
  container: { flex: 1, backgroundColor: COLORS.bg },
  scrollView: { flex: 1 },
  scrollContent: { paddingBottom: 130 },
  servicesSection: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  sectionPad: { paddingHorizontal: 16, marginTop: 14 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  linkAction: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  servicesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  serviceTile: {
    width: '31%',
    minWidth: 96,
    flexGrow: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    alignItems: 'center',
  },
  serviceIconBox: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  serviceLabel: { fontSize: 11, fontWeight: '700', color: COLORS.text, textAlign: 'center' },
  safetyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.dangerBg,
    borderRadius: RADII.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    marginBottom: 8,
  },
  safetyTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  safetyMeta: { fontSize: 11, color: COLORS.danger, marginTop: 1, fontWeight: '600' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaSmall: { fontSize: 11, color: COLORS.textMuted },
  compactTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginTop: 6 },
  sortPillRow: { flexDirection: 'row', backgroundColor: COLORS.surfaceMuted, borderRadius: RADII.pill, padding: 3, borderWidth: 1, borderColor: COLORS.borderLight },
  sortPill: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: RADII.pill },
  sortPillActive: { backgroundColor: COLORS.primary },
  sortText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  sortTextActive: { color: '#FFFFFF' },
  catRow: { gap: 8, paddingBottom: 12 },
  fieldLbl: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  officialToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16, padding: 10, backgroundColor: COLORS.primaryLight, borderRadius: RADII.md },
  officialToggleText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryDark },
  detailAuthor: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  detailMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 4, marginBottom: 12 },
  detailBody: { fontSize: 14, color: COLORS.textSecondary, lineHeight: 21, marginBottom: 16 },
  ownerActions: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  commentsHeading: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  noComments: { fontSize: 13, color: COLORS.textMuted, marginBottom: 12 },
  commentBox: { backgroundColor: COLORS.surfaceMuted, padding: 10, borderRadius: RADII.md },
  commentAuthor: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, marginBottom: 2 },
  commentBody: { fontSize: 13, color: COLORS.text },
});
