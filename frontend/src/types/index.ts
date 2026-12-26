export type AccountStatus = 'UNVERIFIED' | 'ACTIVE' | 'RESTRICTED' | 'SUSPENDED' | 'BANNED';
export type MembershipRole = 'RESIDENT' | 'COORDINATOR' | 'MODERATOR' | 'NEIGHBORHOOD_ADMIN' | 'SYSTEM_ADMIN';
export type VerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export type PostCategory =
  | 'GENERAL'
  | 'UTILITIES_INFRASTRUCTURE'
  | 'COMMUNITY_ACTIVITIES'
  | 'PUBLIC_SAFETY'
  | 'LOCAL_SERVICES'
  | 'LOST_AND_FOUND'
  | 'CULTURAL_MUTUAL_AID';

export type CoordinationCategory =
  | 'EDIR'
  | 'EKUB'
  | 'FUNERAL'
  | 'CULTURAL_GATHERING'
  | 'VOLUNTEER'
  | 'MUTUAL_AID'
  | 'GENERAL_COORDINATION';

export type ChatCategory = 'GENERAL' | 'SECURITY' | 'MARKETPLACE' | 'LOST_FOUND' | 'COORDINATION' | 'SOCIAL';

export interface AuthorSummary {
  id: string;
  full_name: string;
  avatar_url?: string | null;
  reputation_score: number;
  role?: string | null;
  verified: boolean;
}

export interface UserPreferences {
  language: 'en' | 'am';
  notify_messages: boolean;
  notify_comments: boolean;
  notify_events: boolean;
  notify_marketplace: boolean;
  notify_coordination: boolean;
  notify_safety: boolean;
  directory_visible: boolean;
  show_phone_to_neighbors: boolean;
}

export interface MembershipSummary {
  id: string;
  neighborhood_id: string;
  neighborhood_name: string;
  neighborhood_city: string;
  role: MembershipRole;
  verification_status: VerificationStatus;
  is_primary: boolean;
  decision_reason?: string | null;
  created_at: string;
}

export interface User {
  id: string;
  full_name: string;
  email?: string | null;
  phone_number?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  account_status: AccountStatus;
  preferred_language: 'en' | 'am';
  reputation_score: number;
  post_count: number;
  must_change_password: boolean;
  created_at: string;
  preferences?: UserPreferences | null;
  memberships: MembershipSummary[];
}

export interface Neighborhood {
  id: string;
  name: string;
  city: string;
  region: string;
  description?: string | null;
  center_lat: number;
  center_lng: number;
  is_active: boolean;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  has_next: boolean;
}

export interface CommunityPost {
  id: string;
  neighborhood_id: string;
  author: AuthorSummary;
  category: PostCategory;
  title: string;
  body: string;
  is_official: boolean;
  is_pinned: boolean;
  is_trending: boolean;
  image_url?: string | null;
  status: string;
  comment_count: number;
  reaction_count: number;
  user_reacted: boolean;
  edited_at?: string | null;
  created_at: string;
}

export interface CommentItem {
  id: string;
  post_id: string;
  author: AuthorSummary;
  body: string;
  created_at: string;
}

export interface TrendingTopic {
  id: string;
  tag: string;
  title: string;
  post_id: string;
  category: PostCategory;
  engagement: number;
}

export interface CoordinationNotice {
  id: string;
  neighborhood_id: string;
  coordinator: AuthorSummary;
  category: CoordinationCategory;
  title: string;
  description: string;
  organizer_name: string;
  event_datetime?: string | null;
  venue_area: string;
  support_needed?: string | null;
  contact_note?: string | null;
  status: string;
  participating_count: number;
  interested_count: number;
  volunteering_count: number;
  my_response?: 'PARTICIPATING' | 'INTERESTED' | 'VOLUNTEERING' | 'DECLINED' | null;
  created_at: string;
  updated_at: string;
}

export interface ParticipationResponseItem {
  id: string;
  user_id: string;
  user_name: string;
  response_type: string;
  note?: string | null;
  updated_at: string;
}

export interface SafetyReport {
  id: string;
  neighborhood_id: string;
  reporter?: AuthorSummary | null;
  reporter_id?: string | null;
  incident_type: string;
  severity: string;
  title: string;
  description: string;
  area_text: string;
  approx_lat?: number | null;
  approx_lng?: number | null;
  image_url?: string | null;
  is_anonymous_public: boolean;
  verification_status: 'UNVERIFIED' | 'VERIFIED' | 'DISMISSED';
  lifecycle_status: 'ACTIVE' | 'RESOLVED' | 'DISMISSED';
  moderator_note?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export interface LostFoundReport {
  id: string;
  neighborhood_id: string;
  reporter: AuthorSummary;
  report_type: 'LOST' | 'FOUND';
  item_category: string;
  title: string;
  description: string;
  area_text: string;
  incident_date: string;
  image_url?: string | null;
  ownership_prompt?: string | null;
  lifecycle_status: 'OPEN' | 'CLAIMED' | 'RESOLVED' | 'EXPIRED' | 'HIDDEN';
  expires_at: string;
  created_at: string;
}

export interface MarketplaceListing {
  id: string;
  neighborhood_id: string;
  seller: AuthorSummary;
  listing_type: 'GOODS' | 'SERVICE';
  category: string;
  title: string;
  description: string;
  price_etb?: string | number | null;
  is_negotiable: boolean;
  pickup_area: string;
  image_url?: string | null;
  listing_status: 'AVAILABLE' | 'RESERVED' | 'SOLD' | 'REMOVED';
  created_at: string;
}

export interface CommunityEvent {
  id: string;
  neighborhood_id: string;
  organizer: AuthorSummary;
  category: string;
  title: string;
  description: string;
  venue_name: string;
  start_at: string;
  end_at: string;
  status: 'SCHEDULED' | 'CANCELED' | 'COMPLETED';
  going_count: number;
  interested_count: number;
  my_rsvp?: 'GOING' | 'INTERESTED' | 'NOT_GOING' | null;
  created_at: string;
}

export interface ChatThread {
  id: string;
  neighborhood_id: string;
  category: ChatCategory;
  title?: string | null;
  context_type?: string | null;
  context_id?: string | null;
  context_title?: string | null;
  participant: AuthorSummary;
  last_message?: string | null;
  last_message_at: string;
  unread_count: number;
  is_blocked: boolean;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  notification_type: string;
  title: string;
  body: string;
  target_type?: string | null;
  target_id?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ModerationReportItem {
  id: string;
  neighborhood_id: string;
  reporter_id: string;
  reporter_name: string;
  target_type: string;
  target_id: string;
  target_owner_id?: string | null;
  target_preview?: string | null;
  reason: string;
  details?: string | null;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  decision_action?: string | null;
  decision_reason?: string | null;
  conflict_of_interest: boolean;
  created_at: string;
}

export interface MembershipAdminItem {
  id: string;
  user_id: string;
  user_name: string;
  user_email?: string | null;
  user_phone?: string | null;
  neighborhood_id: string;
  neighborhood_name: string;
  role: MembershipRole;
  verification_status: VerificationStatus;
  request_note?: string | null;
  decision_reason?: string | null;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_id: string;
  actor_name: string;
  action_type: string;
  target_type: string;
  target_id: string;
  reason: string;
  created_at: string;
}
