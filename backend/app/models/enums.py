import enum


class AccountStatus(str, enum.Enum):
    UNVERIFIED = "UNVERIFIED"
    ACTIVE = "ACTIVE"
    RESTRICTED = "RESTRICTED"
    SUSPENDED = "SUSPENDED"
    BANNED = "BANNED"


class MembershipRole(str, enum.Enum):
    RESIDENT = "RESIDENT"
    COORDINATOR = "COORDINATOR"
    MODERATOR = "MODERATOR"
    NEIGHBORHOOD_ADMIN = "NEIGHBORHOOD_ADMIN"
    SYSTEM_ADMIN = "SYSTEM_ADMIN"


class VerificationStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    SUSPENDED = "SUSPENDED"


class PostCategory(str, enum.Enum):
    GENERAL = "GENERAL"
    UTILITIES_INFRASTRUCTURE = "UTILITIES_INFRASTRUCTURE"
    COMMUNITY_ACTIVITIES = "COMMUNITY_ACTIVITIES"
    PUBLIC_SAFETY = "PUBLIC_SAFETY"
    LOCAL_SERVICES = "LOCAL_SERVICES"
    LOST_AND_FOUND = "LOST_AND_FOUND"
    CULTURAL_MUTUAL_AID = "CULTURAL_MUTUAL_AID"


class ContentStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    HIDDEN = "HIDDEN"
    DELETED = "DELETED"


class ReactionType(str, enum.Enum):
    HELPFUL = "HELPFUL"
    LIKE = "LIKE"
    ACKNOWLEDGE = "ACKNOWLEDGE"


class CoordinationCategory(str, enum.Enum):
    EDIR = "EDIR"
    EKUB = "EKUB"
    FUNERAL = "FUNERAL"
    CULTURAL_GATHERING = "CULTURAL_GATHERING"
    VOLUNTEER = "VOLUNTEER"
    MUTUAL_AID = "MUTUAL_AID"
    GENERAL_COORDINATION = "GENERAL_COORDINATION"


class CoordinationStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    UPDATED = "UPDATED"
    CLOSED = "CLOSED"
    CANCELED = "CANCELED"
    HIDDEN = "HIDDEN"


class ParticipationResponseType(str, enum.Enum):
    PARTICIPATING = "PARTICIPATING"
    INTERESTED = "INTERESTED"
    VOLUNTEERING = "VOLUNTEERING"
    DECLINED = "DECLINED"


class SafetyIncidentType(str, enum.Enum):
    HAZARD = "HAZARD"
    UTILITY_DANGER = "UTILITY_DANGER"
    SECURITY_INCIDENT = "SECURITY_INCIDENT"
    FIRE = "FIRE"
    SUSPICIOUS_ACTIVITY = "SUSPICIOUS_ACTIVITY"
    OTHER = "OTHER"


class SeverityLevel(str, enum.Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class SafetyVerificationStatus(str, enum.Enum):
    UNVERIFIED = "UNVERIFIED"
    VERIFIED = "VERIFIED"
    DISMISSED = "DISMISSED"


class SafetyLifecycleStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    RESOLVED = "RESOLVED"
    DISMISSED = "DISMISSED"


class LostFoundType(str, enum.Enum):
    LOST = "LOST"
    FOUND = "FOUND"


class LostFoundCategory(str, enum.Enum):
    ID_DOCUMENTS = "ID_DOCUMENTS"
    KEYS = "KEYS"
    ELECTRONICS = "ELECTRONICS"
    WALLET_BAG = "WALLET_BAG"
    PET = "PET"
    OTHER = "OTHER"


class LostFoundStatus(str, enum.Enum):
    OPEN = "OPEN"
    CLAIMED = "CLAIMED"
    RESOLVED = "RESOLVED"
    EXPIRED = "EXPIRED"
    HIDDEN = "HIDDEN"


class ListingType(str, enum.Enum):
    GOODS = "GOODS"
    SERVICE = "SERVICE"


class MarketplaceStatus(str, enum.Enum):
    AVAILABLE = "AVAILABLE"
    RESERVED = "RESERVED"
    SOLD = "SOLD"
    REMOVED = "REMOVED"


class EventCategory(str, enum.Enum):
    CLEANUP = "CLEANUP"
    CULTURE = "CULTURE"
    MEETING = "MEETING"
    VOLUNTEER = "VOLUNTEER"
    SPORT = "SPORT"
    OTHER = "OTHER"


class EventStatus(str, enum.Enum):
    SCHEDULED = "SCHEDULED"
    CANCELED = "CANCELED"
    COMPLETED = "COMPLETED"


class RSVPStatus(str, enum.Enum):
    GOING = "GOING"
    INTERESTED = "INTERESTED"
    NOT_GOING = "NOT_GOING"


class ChatCategory(str, enum.Enum):
    GENERAL = "GENERAL"
    SECURITY = "SECURITY"
    MARKETPLACE = "MARKETPLACE"
    LOST_FOUND = "LOST_FOUND"
    COORDINATION = "COORDINATION"
    SOCIAL = "SOCIAL"


class ReportReason(str, enum.Enum):
    MISINFORMATION = "MISINFORMATION"
    HARASSMENT = "HARASSMENT"
    SCAM = "SCAM"
    FALSE_ALERT = "FALSE_ALERT"
    SPAM = "SPAM"
    PRIVACY_EXPOSURE = "PRIVACY_EXPOSURE"
    PROHIBITED_ITEM = "PROHIBITED_ITEM"
    OTHER = "OTHER"


class ReportStatus(str, enum.Enum):
    OPEN = "OPEN"
    RESOLVED = "RESOLVED"
    DISMISSED = "DISMISSED"


class NotificationType(str, enum.Enum):
    MEMBERSHIP = "MEMBERSHIP"
    OFFICIAL_ANNOUNCEMENT = "OFFICIAL_ANNOUNCEMENT"
    POST_INTERACTION = "POST_INTERACTION"
    SAFETY_ALERT = "SAFETY_ALERT"
    LOST_FOUND = "LOST_FOUND"
    MARKETPLACE = "MARKETPLACE"
    MESSAGE = "MESSAGE"
    EVENT = "EVENT"
    COORDINATION = "COORDINATION"
    MODERATION = "MODERATION"
