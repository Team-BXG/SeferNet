import Constants from 'expo-constants';
import { Platform } from 'react-native';
import {
  AuditLogItem,
  AuthorSummary,
  ChatMessage,
  ChatThread,
  CommentItem,
  CommunityEvent,
  CommunityPost,
  CoordinationNotice,
  LostFoundReport,
  MarketplaceListing,
  MembershipAdminItem,
  MembershipSummary,
  ModerationReportItem,
  Neighborhood,
  NotificationItem,
  Paginated,
  ParticipationResponseItem,
  SafetyReport,
  TrendingTopic,
  User,
  UserPreferences,
} from '../types';
import { getStoredItem, removeStoredItem, setStoredItem } from './storage';

const ACCESS_KEY = 'sefernet_access_token';
const REFRESH_KEY = 'sefernet_refresh_token';
const NEIGHBORHOOD_KEY = 'sefernet_active_neighborhood_id';

export function resolveApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.replace(/\/+$/, '');
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const host = window.location.hostname || '127.0.0.1';
    return `http://${host}:8000`;
  }
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host) return `http://${host}:8000`;
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8000';
  }
  return 'http://127.0.0.1:8000';
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let inMemoryAccessToken: string | null = null;
let inMemoryRefreshToken: string | null = null;
let inMemoryNeighborhoodId: string | null = null;
let onSessionExpiredCallback: (() => void) | null = null;

export function setOnSessionExpired(cb: () => void) {
  onSessionExpiredCallback = cb;
}

export async function loadSessionTokens() {
  inMemoryAccessToken = await getStoredItem(ACCESS_KEY);
  inMemoryRefreshToken = await getStoredItem(REFRESH_KEY);
  inMemoryNeighborhoodId = await getStoredItem(NEIGHBORHOOD_KEY);
  return {
    accessToken: inMemoryAccessToken,
    refreshToken: inMemoryRefreshToken,
    neighborhoodId: inMemoryNeighborhoodId,
  };
}

export async function saveSessionTokens(access: string, refresh: string) {
  inMemoryAccessToken = access;
  inMemoryRefreshToken = refresh;
  await setStoredItem(ACCESS_KEY, access);
  await setStoredItem(REFRESH_KEY, refresh);
}

export async function saveActiveNeighborhoodId(id: string | null) {
  inMemoryNeighborhoodId = id;
  if (id) {
    await setStoredItem(NEIGHBORHOOD_KEY, id);
  } else {
    await removeStoredItem(NEIGHBORHOOD_KEY);
  }
}

export async function clearSessionTokens() {
  inMemoryAccessToken = null;
  inMemoryRefreshToken = null;
  inMemoryNeighborhoodId = null;
  await removeStoredItem(ACCESS_KEY);
  await removeStoredItem(REFRESH_KEY);
  await removeStoredItem(NEIGHBORHOOD_KEY);
}

export function getAccessTokenSync() {
  return inMemoryAccessToken;
}

export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  const base = resolveApiBaseUrl();
  const full = url.startsWith('/') ? `${base}${url}` : `${base}/${url}`;
  if (url.startsWith('/api/v1/media/files/') && inMemoryAccessToken) {
    const sep = full.includes('?') ? '&' : '?';
    return `${full}${sep}token=${encodeURIComponent(inMemoryAccessToken)}`;
  }
  return full;
}

function extractErrorMessage(data: any, fallback: string): string {
  if (!data) return fallback;
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    return data.detail.map((d: any) => d.msg || JSON.stringify(d)).join('; ');
  }
  if (typeof data.message === 'string') return data.message;
  return fallback;
}

async function tryRefresh(): Promise<boolean> {
  if (!inMemoryRefreshToken) return false;
  try {
    const resp = await fetch(`${resolveApiBaseUrl()}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: inMemoryRefreshToken }),
    });
    if (!resp.ok) return false;
    const data = await resp.json();
    await saveSessionTokens(data.access_token, data.refresh_token);
    return true;
  } catch {
    return false;
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: any; auth?: boolean; retryOn401?: boolean } = {}
): Promise<T> {
  const { method = 'GET', body, auth = true, retryOn401 = true } = options;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth && inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  if (inMemoryNeighborhoodId) {
    headers['X-Neighborhood-Id'] = inMemoryNeighborhoodId;
  }

  let resp: Response;
  try {
    resp = await fetch(`${resolveApiBaseUrl()}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Unable to reach SeferNet backend server. Check that FastAPI is running on port 8000.', 0);
  }

  if (resp.status === 401 && auth && retryOn401) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return request<T>(path, { method, body, auth, retryOn401: false });
    }
    await clearSessionTokens();
    if (onSessionExpiredCallback) onSessionExpiredCallback();
  }

  const text = await resp.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!resp.ok) {
    throw new ApiError(extractErrorMessage(data, `Request failed (${resp.status})`), resp.status);
  }
  return data as T;
}

export const api = {
  // Auth
  register: (payload: {
    full_name: string;
    email?: string;
    phone_number?: string;
    password: string;
    confirm_password: string;
    preferred_language: 'en' | 'am';
  }) => request<{ access_token: string; refresh_token: string; user: User }>('/api/v1/auth/register', { method: 'POST', body: payload, auth: false }),

  login: (identifier: string, password: string) =>
    request<{ access_token: string; refresh_token: string; user: User }>('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier, password },
      auth: false,
    }),

  logout: () =>
    request<{ message: string }>('/api/v1/auth/logout', {
      method: 'POST',
      body: { refresh_token: inMemoryRefreshToken },
    }),

  requestPasswordRecovery: (identifier: string) =>
    request<{ message: string; dev_otp_preview?: string }>('/api/v1/auth/password-recovery', {
      method: 'POST',
      body: { identifier },
      auth: false,
    }),

  confirmPasswordReset: (payload: {
    identifier: string;
    otp_code: string;
    new_password: string;
    confirm_password: string;
  }) => request<{ message: string }>('/api/v1/auth/password-reset', { method: 'POST', body: payload, auth: false }),

  changePassword: (payload: { current_password: string; new_password: string; confirm_password: string }) =>
    request<{ message: string }>('/api/v1/auth/change-password', { method: 'POST', body: payload }),

  // Users & Preferences
  getMe: () => request<User>('/api/v1/users/me'),
  updateProfile: (payload: { full_name?: string; bio?: string; avatar_url?: string | null; preferred_language?: 'en' | 'am' }) =>
    request<User>('/api/v1/users/me', { method: 'PATCH', body: payload }),
  updatePreferences: (payload: Partial<UserPreferences>) =>
    request<UserPreferences>('/api/v1/users/me/preferences', { method: 'PATCH', body: payload }),
  listNeighbors: () => request<AuthorSummary[]>('/api/v1/users/neighbors'),
  listBlockedUsers: () => request<AuthorSummary[]>('/api/v1/users/blocks'),
  blockUser: (userId: string, reason?: string) =>
    request<{ message: string }>(`/api/v1/users/${userId}/block`, { method: 'PUT', body: { reason } }),
  unblockUser: (userId: string) => request<{ message: string }>(`/api/v1/users/${userId}/block`, { method: 'DELETE' }),

  // Neighborhoods
  listNeighborhoods: (q?: string) =>
    request<Neighborhood[]>(`/api/v1/neighborhoods${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  getMyMemberships: () => request<MembershipSummary[]>('/api/v1/neighborhoods/my-memberships'),
  joinNeighborhood: (neighborhoodId: string, request_note?: string) =>
    request<MembershipSummary>(`/api/v1/neighborhoods/${neighborhoodId}/join`, {
      method: 'POST',
      body: { request_note },
    }),

  // Posts & Feed
  listPosts: (params: { sort?: 'recent' | 'hot'; category?: string; official_only?: boolean; page?: number; page_size?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.sort) qs.set('sort', params.sort);
    if (params.category) qs.set('category', params.category);
    if (params.official_only) qs.set('official_only', 'true');
    if (params.page) qs.set('page', String(params.page));
    if (params.page_size) qs.set('page_size', String(params.page_size));
    return request<Paginated<CommunityPost>>(`/api/v1/posts?${qs.toString()}`);
  },
  getTrending: () => request<TrendingTopic[]>('/api/v1/posts/trending'),
  createPost: (payload: { category: string; title: string; body: string; is_official?: boolean; is_pinned?: boolean }) =>
    request<CommunityPost>('/api/v1/posts', { method: 'POST', body: payload }),
  updatePost: (postId: string, payload: { title?: string; body?: string; category?: string }) =>
    request<CommunityPost>(`/api/v1/posts/${postId}`, { method: 'PATCH', body: payload }),
  deletePost: (postId: string) => request<{ message: string }>(`/api/v1/posts/${postId}`, { method: 'DELETE' }),
  listComments: (postId: string) => request<CommentItem[]>(`/api/v1/posts/${postId}/comments`),
  addComment: (postId: string, body: string) =>
    request<CommentItem>(`/api/v1/posts/${postId}/comments`, { method: 'POST', body: { body } }),
  toggleReaction: (postId: string, reaction_type = 'HELPFUL') =>
    request<{ reacted: boolean; reaction_count: number }>(`/api/v1/posts/${postId}/reactions`, {
      method: 'PUT',
      body: { reaction_type },
    }),

  // Coordination (Edir, Ekub, Funeral, Cultural, Volunteer)
  listCoordination: (params: { category?: string; mine_only?: boolean; page?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.category) qs.set('category', params.category);
    if (params.mine_only) qs.set('mine_only', 'true');
    if (params.page) qs.set('page', String(params.page));
    return request<Paginated<CoordinationNotice>>(`/api/v1/coordination?${qs.toString()}`);
  },
  createCoordination: (payload: {
    category: string;
    title: string;
    description: string;
    organizer_name: string;
    event_datetime?: string;
    venue_area: string;
    support_needed?: string;
    contact_note?: string;
  }) => request<CoordinationNotice>('/api/v1/coordination', { method: 'POST', body: payload }),
  updateCoordination: (noticeId: string, payload: any) =>
    request<CoordinationNotice>(`/api/v1/coordination/${noticeId}`, { method: 'PATCH', body: payload }),
  respondCoordination: (noticeId: string, response_type: string, note?: string) =>
    request<CoordinationNotice>(`/api/v1/coordination/${noticeId}/respond`, {
      method: 'PUT',
      body: { response_type, note },
    }),
  listCoordinationResponses: (noticeId: string) =>
    request<ParticipationResponseItem[]>(`/api/v1/coordination/${noticeId}/responses`),

  // Safety
  listSafetyAlerts: (params: { verification_status?: string; lifecycle_status?: string; mine_only?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (params.verification_status) qs.set('verification_status', params.verification_status);
    if (params.lifecycle_status) qs.set('lifecycle_status', params.lifecycle_status);
    if (params.mine_only) qs.set('mine_only', 'true');
    return request<Paginated<SafetyReport>>(`/api/v1/safety-alerts?${qs.toString()}`);
  },
  submitSafetyAlert: (payload: {
    incident_type: string;
    severity: string;
    title: string;
    description: string;
    area_text: string;
    image_url?: string | null;
    is_anonymous_public?: boolean;
  }) => request<SafetyReport>('/api/v1/safety-alerts', { method: 'POST', body: payload }),
  reviewSafetyAlert: (reportId: string, payload: { verification_status?: string; lifecycle_status?: string; reason: string }) =>
    request<SafetyReport>(`/api/v1/safety-alerts/${reportId}/review`, { method: 'PATCH', body: payload }),

  // Lost & Found
  listLostFound: (params: { report_type?: string; item_category?: string; lifecycle_status?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.report_type) qs.set('report_type', params.report_type);
    if (params.item_category) qs.set('item_category', params.item_category);
    if (params.lifecycle_status) qs.set('lifecycle_status', params.lifecycle_status);
    return request<Paginated<LostFoundReport>>(`/api/v1/lost-found?${qs.toString()}`);
  },
  createLostFound: (payload: {
    report_type: 'LOST' | 'FOUND';
    item_category: string;
    title: string;
    description: string;
    area_text: string;
    image_url?: string | null;
    ownership_prompt?: string;
  }) => request<LostFoundReport>('/api/v1/lost-found', { method: 'POST', body: payload }),
  updateLostFoundStatus: (reportId: string, lifecycle_status: string) =>
    request<LostFoundReport>(`/api/v1/lost-found/${reportId}/status`, { method: 'PATCH', body: { lifecycle_status } }),

  // Marketplace
  listMarketplace: (params: { listing_type?: string; category?: string; status?: string; q?: string; sort?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.listing_type) qs.set('listing_type', params.listing_type);
    if (params.category) qs.set('category', params.category);
    if (params.status) qs.set('status', params.status);
    if (params.q) qs.set('q', params.q);
    if (params.sort) qs.set('sort', params.sort);
    return request<Paginated<MarketplaceListing>>(`/api/v1/marketplace?${qs.toString()}`);
  },
  createListing: (payload: {
    listing_type: 'GOODS' | 'SERVICE';
    category: string;
    title: string;
    description: string;
    price_etb?: number | null;
    is_negotiable: boolean;
    pickup_area: string;
    image_url?: string | null;
  }) => request<MarketplaceListing>('/api/v1/marketplace', { method: 'POST', body: payload }),
  updateListing: (listingId: string, payload: any) =>
    request<MarketplaceListing>(`/api/v1/marketplace/${listingId}`, { method: 'PATCH', body: payload }),
  removeListing: (listingId: string) =>
    request<{ message: string }>(`/api/v1/marketplace/${listingId}`, { method: 'DELETE' }),
  contactSeller: (listingId: string, initial_message?: string) =>
    request<ChatThread>(
      `/api/v1/marketplace/${listingId}/inquire${initial_message ? `?initial_message=${encodeURIComponent(initial_message)}` : ''}`,
      { method: 'POST' }
    ),

  // Events
  listEvents: (params: { category?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.category) qs.set('category', params.category);
    return request<Paginated<CommunityEvent>>(`/api/v1/events?${qs.toString()}`);
  },
  createEvent: (payload: {
    category: string;
    title: string;
    description: string;
    venue_name: string;
    start_at: string;
    end_at: string;
  }) => request<CommunityEvent>('/api/v1/events', { method: 'POST', body: payload }),
  updateEvent: (eventId: string, payload: any) =>
    request<CommunityEvent>(`/api/v1/events/${eventId}`, { method: 'PATCH', body: payload }),
  rsvpEvent: (eventId: string, rsvp_status: 'GOING' | 'INTERESTED' | 'NOT_GOING') =>
    request<CommunityEvent>(`/api/v1/events/${eventId}/rsvp`, { method: 'PUT', body: { rsvp_status } }),

  // Chats
  listChats: (category?: string) =>
    request<ChatThread[]>(`/api/v1/chats${category ? `?category=${encodeURIComponent(category)}` : ''}`),
  openChat: (payload: {
    recipient_id: string;
    category: string;
    context_type?: string;
    context_id?: string;
    context_title?: string;
    initial_message?: string;
  }) => request<ChatThread>('/api/v1/chats', { method: 'POST', body: payload }),
  getMessages: (conversationId: string) => request<ChatMessage[]>(`/api/v1/chats/${conversationId}/messages`),
  sendMessage: (conversationId: string, body: string) =>
    request<ChatMessage>(`/api/v1/chats/${conversationId}/messages`, { method: 'POST', body: { body } }),

  // Notifications
  listNotifications: (unread_only = false) =>
    request<{ unread_count: number; items: NotificationItem[] }>(`/api/v1/notifications?unread_only=${unread_only}`),
  markNotificationsRead: (payload: { notification_ids?: string[]; mark_all?: boolean }) =>
    request<{ unread_count: number }>('/api/v1/notifications/read', { method: 'POST', body: payload }),

  // Moderation & Admin
  submitReport: (payload: { target_type: string; target_id: string; reason: string; details?: string }) =>
    request<ModerationReportItem>('/api/v1/moderation/reports', { method: 'POST', body: payload }),
  listModerationReports: (params: { status?: string; target_type?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.target_type) qs.set('target_type', params.target_type);
    return request<Paginated<ModerationReportItem>>(`/api/v1/moderation/reports?${qs.toString()}`);
  },
  decideModerationReport: (reportId: string, action: string, reason: string) =>
    request<ModerationReportItem>(`/api/v1/moderation/reports/${reportId}/decide`, {
      method: 'POST',
      body: { action, reason },
    }),
  listAuditLogs: () => request<Paginated<AuditLogItem>>('/api/v1/moderation/audit-logs'),

  listAdminMemberships: (verification_status?: string) =>
    request<MembershipAdminItem[]>(
      `/api/v1/admin/memberships${verification_status ? `?verification_status=${verification_status}` : ''}`
    ),
  decideMembership: (membershipId: string, verification_status: string, reason: string) =>
    request<MembershipAdminItem>(`/api/v1/admin/memberships/${membershipId}/decision`, {
      method: 'PATCH',
      body: { verification_status, reason },
    }),
  assignMembershipRole: (membershipId: string, role: string, reason: string) =>
    request<MembershipAdminItem>(`/api/v1/admin/memberships/${membershipId}/role`, {
      method: 'PATCH',
      body: { role, reason },
    }),

  // Media Uploads
  uploadImage: async (
    asset: { uri: string; fileName?: string | null; mimeType?: string | null; file?: any; fileSize?: number | null },
    entityType?: string
  ): Promise<{ id: string; url: string; mime_type: string; size_bytes: number }> => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    const mime = (asset.mimeType || 'image/jpeg').toLowerCase();
    if (asset.mimeType && !allowedMimes.includes(mime)) {
      throw new ApiError('Only JPEG, PNG, and WebP images are permitted.', 415);
    }
    if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
      throw new ApiError('Image exceeds maximum size of 5 MB.', 413);
    }

    const formData = new FormData();
    const filename = asset.fileName || `upload_${Date.now()}.${mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'}`;
    if (Platform.OS === 'web') {
      if (asset.file) {
        formData.append('file', asset.file, filename);
      } else {
        const blob = await fetch(asset.uri).then((r) => r.blob());
        formData.append('file', blob, filename);
      }
    } else {
      formData.append('file', { uri: asset.uri, name: filename, type: mime } as any);
    }

    const sendUpload = async (): Promise<Response> => {
      const headers: Record<string, string> = {};
      if (inMemoryAccessToken) headers.Authorization = `Bearer ${inMemoryAccessToken}`;
      const qs = entityType ? `?entity_type=${encodeURIComponent(entityType)}` : '';
      return fetch(`${resolveApiBaseUrl()}/api/v1/media/upload${qs}`, {
        method: 'POST',
        headers,
        body: formData,
      });
    };

    let resp = await sendUpload();
    if (resp.status === 401) {
      const refreshed = await tryRefresh();
      if (refreshed) resp = await sendUpload();
    }
    const text = await resp.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!resp.ok) {
      throw new ApiError(extractErrorMessage(data, `Upload failed (${resp.status})`), resp.status);
    }
    return data;
  },

  // Unified Search & AI
  searchAll: (q: string, scope = 'all') =>
    request<Record<string, any[]>>(`/api/v1/search?q=${encodeURIComponent(q)}&scope=${scope}`),
  askAI: (query: string) =>
    request<{ available: boolean; answer: string; citations: any[]; notice?: string }>('/api/v1/ai/ask', {
      method: 'POST',
      body: { query },
    }),
};
