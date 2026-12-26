"""Development database seed script for SeferNet.

Usage:
  python seed.py          # Idempotent seed (skips if Kebele 14 already seeded)
  python seed.py --reset  # Truncates all tables and reseeds fresh demo data
"""
import argparse
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
import secrets
from sqlalchemy import select, text
from app.core.database import SessionLocal, engine
from app.core.security import hash_password
from app.models import (
    AccountStatus,
    AuditLog,
    Base,
    ChatCategory,
    Comment,
    CommunityEvent,
    CommunityMembership,
    CommunityPost,
    ContentStatus,
    Conversation,
    ConversationParticipant,
    CoordinationCategory,
    CoordinationNotice,
    CoordinationResponse,
    CoordinationStatus,
    EventCategory,
    EventRSVP,
    EventStatus,
    ListingType,
    LostFoundCategory,
    LostFoundReport,
    LostFoundStatus,
    LostFoundType,
    MarketplaceListing,
    MarketplaceStatus,
    MembershipRole,
    Message,
    ModerationReport,
    Neighborhood,
    Notification,
    NotificationType,
    ParticipationResponseType,
    PostCategory,
    Reaction,
    ReactionType,
    ReportReason,
    ReportStatus,
    RSVPStatus,
    SafetyIncidentType,
    SafetyLifecycleStatus,
    SafetyReport,
    SafetyVerificationStatus,
    SeverityLevel,
    User,
    UserPreference,
    VerificationStatus,
)


def _gen_dev_password(prefix: str) -> str:
    return f"SeferNet!{prefix}{secrets.token_hex(3)}"


def seed_database(reset: bool = False) -> Path:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    creds_path = Path(__file__).resolve().parent.parent / "DEV_CREDENTIALS.local.txt"

    try:
        if reset:
            db.execute(
                text(
                    "TRUNCATE TABLE audit_logs, moderation_reports, notifications, messages, "
                    "conversation_participants, conversations, event_rsvps, community_events, "
                    "marketplace_listings, lost_found_reports, safety_reports, coordination_responses, "
                    "coordination_notices, reactions, comments, community_posts, "
                    "community_memberships, neighborhoods, media_attachments, password_reset_tokens, "
                    "refresh_tokens, user_blocks, user_preferences, users RESTART IDENTITY CASCADE"
                )
            )
            db.commit()

        existing = db.scalars(select(Neighborhood).where(Neighborhood.name == "Kebele 14")).first()
        if existing and not reset:
            print("Database already seeded for Kebele 14. Use `python seed.py --reset` to reset.")
            return creds_path

        now = datetime.now(timezone.utc)

        # 1. Neighborhoods
        kebele14 = Neighborhood(
            name="Kebele 14",
            city="Bahir Dar",
            region="Amhara",
            description="Kebele 14 residential community near Lake Tana, Bahir Dar.",
            center_lat=11.5936,
            center_lng=37.3908,
        )
        kebele07 = Neighborhood(
            name="Kebele 07",
            city="Bahir Dar",
            region="Amhara",
            description="Kebele 07 neighborhood used to verify strict neighborhood data isolation.",
            center_lat=11.5820,
            center_lng=37.3810,
        )
        db.add_all([kebele14, kebele07])
        db.flush()

        # 2. Demo Accounts across all roles
        account_specs = [
            ("Kebele Admin (Abebe Bikila)", "admin@sefernet.et", "+251911000001", AccountStatus.ACTIVE, "Adm", MembershipRole.NEIGHBORHOOD_ADMIN, VerificationStatus.APPROVED, kebele14, 18, 620),
            ("Moderator (Selamawit Tadesse)", "moderator@sefernet.et", "+251911000002", AccountStatus.ACTIVE, "Mod", MembershipRole.MODERATOR, VerificationStatus.APPROVED, kebele14, 9, 490),
            ("Coordinator (Edir Lead Tesfaye)", "coordinator@sefernet.et", "+251911000003", AccountStatus.ACTIVE, "Crd", MembershipRole.COORDINATOR, VerificationStatus.APPROVED, kebele14, 14, 540),
            ("Dawit Belay", "dawit@sefernet.et", "+251911000004", AccountStatus.ACTIVE, "Res1", MembershipRole.RESIDENT, VerificationStatus.APPROVED, kebele14, 12, 452),
            ("Tigist Gebre", "tigist@sefernet.et", "+251911000005", AccountStatus.ACTIVE, "Res2", MembershipRole.RESIDENT, VerificationStatus.APPROVED, kebele14, 7, 315),
            ("Mekdes Alemu (Unverified)", "newuser@sefernet.et", "+251911000006", AccountStatus.UNVERIFIED, "Unv", MembershipRole.RESIDENT, VerificationStatus.PENDING, kebele14, 0, 0),
            ("Kebele 07 Neighbor", "kebele07@sefernet.et", "+251911000007", AccountStatus.ACTIVE, "K07", MembershipRole.RESIDENT, VerificationStatus.APPROVED, kebele07, 2, 40),
        ]

        users_by_email: dict[str, User] = {}
        creds_lines = [
            "SEFERNET LOCAL DEVELOPMENT DEMO CREDENTIALS",
            "=" * 50,
            f"Generated at: {now.isoformat()}",
            "Note: Development-only accounts. Change passwords before any non-local use.",
            "",
        ]

        for name, email, phone, acc_status, tag, role, ver_status, neigh, p_count, rep in account_specs:
            pw = _gen_dev_password(tag)
            user = User(
                full_name=name,
                email=email,
                phone_number=phone,
                password_hash=hash_password(pw),
                account_status=acc_status,
                preferred_language="en",
                post_count=p_count,
                reputation_score=rep,
                must_change_password=False,
            )
            db.add(user)
            db.flush()
            db.add(UserPreference(user_id=user.id, language="en"))
            db.add(
                CommunityMembership(
                    user_id=user.id,
                    neighborhood_id=neigh.id,
                    role=role,
                    verification_status=ver_status,
                    is_primary=True,
                    request_note="Seeded development membership",
                    decision_reason="Initial development seed" if ver_status == VerificationStatus.APPROVED else None,
                    reviewed_at=now if ver_status == VerificationStatus.APPROVED else None,
                )
            )
            users_by_email[email] = user
            creds_lines.append(
                f"Role: {role.value} ({ver_status.value}) | Neighborhood: {neigh.name}\n"
                f"  Name:     {name}\n"
                f"  Login:    {email}  (or {phone})\n"
                f"  Password: {pw}\n"
            )

        admin = users_by_email["admin@sefernet.et"]
        mod = users_by_email["moderator@sefernet.et"]
        coord = users_by_email["coordinator@sefernet.et"]
        dawit = users_by_email["dawit@sefernet.et"]
        tigist = users_by_email["tigist@sefernet.et"]
        unverified = users_by_email["newuser@sefernet.et"]
        k07_user = users_by_email["kebele07@sefernet.et"]

        # 3. Community Posts (Official + Utilities + Cleanup + Kebele 07 isolation sample)
        post_water = CommunityPost(
            neighborhood_id=kebele14.id,
            author_id=admin.id,
            category=PostCategory.UTILITIES_INFRASTRUCTURE,
            title="Water Supply Schedule Update — Zone A & B",
            body=(
                "Official notice from Kebele 14 office: Municipal water pumping for Zone A and Zone B "
                "is active today from 06:00 AM to 05:00 PM. Please store household reserves and report "
                "any burst pipes near the main road immediately."
            ),
            is_official=True,
            is_pinned=True,
            is_trending=True,
            reaction_count=14,
            comment_count=2,
            created_at=now - timedelta(hours=1),
        )
        post_road = CommunityPost(
            neighborhood_id=kebele14.id,
            author_id=admin.id,
            category=PostCategory.UTILITIES_INFRASTRUCTURE,
            title="New Cobblestone Road Project — Block 3 Detour",
            body=(
                "Cobblestone paving along Block 3 access lane starts Monday morning. Vehicle traffic "
                "should use the East Gate route for the next 10 days."
            ),
            is_official=True,
            is_trending=True,
            reaction_count=9,
            comment_count=1,
            created_at=now - timedelta(hours=5),
        )
        post_cleanup = CommunityPost(
            neighborhood_id=kebele14.id,
            author_id=dawit.id,
            category=PostCategory.COMMUNITY_ACTIVITIES,
            title="Monthly Neighborhood Cleanup",
            body=(
                "Let's gather this Saturday at 07:30 AM at the main square for our community cleaning day. "
                "Shovels, brooms, and gloves will be provided by the Kebele 14 office."
            ),
            is_official=False,
            is_trending=True,
            reaction_count=11,
            comment_count=1,
            created_at=now - timedelta(hours=2),
        )
        post_trash = CommunityPost(
            neighborhood_id=kebele14.id,
            author_id=tigist.id,
            category=PostCategory.GENERAL,
            title="Sanitation Truck Arriving on Lower Street",
            body="The municipal waste collection truck just passed the mosque junction and is heading toward Block 4.",
            is_official=False,
            reaction_count=6,
            comment_count=0,
            created_at=now - timedelta(hours=4),
        )
        post_k07 = CommunityPost(
            neighborhood_id=kebele07.id,
            author_id=k07_user.id,
            category=PostCategory.GENERAL,
            title="Kebele 07 Internal Water Notice",
            body="This post belongs exclusively to Kebele 07 and must not appear in Kebele 14 feeds.",
            is_official=False,
            created_at=now - timedelta(hours=1),
        )
        db.add_all([post_water, post_road, post_cleanup, post_trash, post_k07])
        db.flush()

        db.add_all([
            Comment(post_id=post_water.id, author_id=dawit.id, body="Thank you, water pressure is strong on Block 2 right now."),
            Comment(post_id=post_water.id, author_id=tigist.id, body="Confirmed on Upper Street as well."),
            Comment(post_id=post_cleanup.id, author_id=coord.id, body="Our youth volunteer group will bring extra waste sacks."),
            Reaction(post_id=post_water.id, user_id=dawit.id, reaction_type=ReactionType.HELPFUL),
            Reaction(post_id=post_cleanup.id, user_id=tigist.id, reaction_type=ReactionType.HELPFUL),
        ])

        # 4. Edir, Ekub & Cultural Coordination Notices (non-financial)
        edir_notice = CoordinationNotice(
            neighborhood_id=kebele14.id,
            coordinator_id=coord.id,
            category=CoordinationCategory.EDIR,
            title="Selam Edir Monthly Assembly & Tent Maintenance",
            description=(
                "Monthly coordination meeting for Selam Edir members to review tent and chair inventory "
                "and assign neighborhood hospitality teams. No financial transactions are collected on SeferNet."
            ),
            organizer_name="Selam Edir Committee",
            event_datetime=now + timedelta(days=2, hours=3),
            venue_area="Kebele 14 Edir Hall (Near St. George Church)",
            support_needed="2 volunteers to inspect chairs and canopies",
            contact_note="Message Coordinator Tesfaye on SeferNet",
            status=CoordinationStatus.ACTIVE,
        )
        funeral_notice = CoordinationNotice(
            neighborhood_id=kebele14.id,
            coordinator_id=coord.id,
            category=CoordinationCategory.FUNERAL,
            title="Bereavement & Funeral Calling — Ato Worku Family",
            description=(
                "With deep sorrow we announce the passing of Ato Worku's elder brother. "
                "Neighbors are invited to offer comfort at the family compound today and attend the procession tomorrow morning."
            ),
            organizer_name="Kebele 14 Edir Elders",
            event_datetime=now + timedelta(days=1, hours=2),
            venue_area="Block 5 Compound (Dinkuan Tent)",
            support_needed="Afternoon coffee/hospitality assistance from Block 5 neighbors",
            contact_note="Coordinate via SeferNet Coordination tab",
            status=CoordinationStatus.ACTIVE,
        )
        ekub_notice = CoordinationNotice(
            neighborhood_id=kebele14.id,
            coordinator_id=coord.id,
            category=CoordinationCategory.EKUB,
            title="Abay Artisans Ekub — Weekly Gathering Schedule",
            description=(
                "Informational reminder: This week's rotating draw gathering takes place Sunday at 10:00 AM. "
                "All contributions and records continue to be handled directly in person by the elected Ekub committee."
            ),
            organizer_name="Abay Artisans Ekub",
            event_datetime=now + timedelta(days=3),
            venue_area="Meskel Square Tea House, Kebele 14",
            support_needed=None,
            contact_note="Confirm attendance below",
            status=CoordinationStatus.ACTIVE,
        )
        tana_notice = CoordinationNotice(
            neighborhood_id=kebele14.id,
            coordinator_id=coord.id,
            category=CoordinationCategory.CULTURAL_GATHERING,
            title="Tana Cultural Coffee & Heritage Evening",
            description="Community cultural gathering celebrating local music, buna ceremony, and youth storytelling.",
            organizer_name="Kebele 14 Culture Club",
            event_datetime=now + timedelta(days=5, hours=6),
            venue_area="Lake Tana Shore Park",
            support_needed="Traditional seating mats & volunteers for setup",
            status=CoordinationStatus.ACTIVE,
        )
        db.add_all([edir_notice, funeral_notice, ekub_notice, tana_notice])
        db.flush()

        db.add_all([
            CoordinationResponse(notice_id=edir_notice.id, user_id=dawit.id, response_type=ParticipationResponseType.VOLUNTEERING, note="Can help inspect canopies"),
            CoordinationResponse(notice_id=funeral_notice.id, user_id=tigist.id, response_type=ParticipationResponseType.PARTICIPATING, note="Bringing coffee supplies"),
        ])

        # 5. Safety Reports across lifecycle states
        safety_verified = SafetyReport(
            neighborhood_id=kebele14.id,
            reporter_id=dawit.id,
            incident_type=SafetyIncidentType.UTILITY_DANGER,
            severity=SeverityLevel.HIGH,
            title="Low-Hanging Power Cable Near School Gate",
            description="An electrical feeder cable dropped slightly after last night's wind near the elementary school crossing. Avoid touching poles.",
            area_text="Kebele 14 Elementary School Road",
            approx_lat=11.594,
            approx_lng=37.391,
            verification_status=SafetyVerificationStatus.VERIFIED,
            lifecycle_status=SafetyLifecycleStatus.ACTIVE,
            moderator_note="Confirmed by Kebele patrol; electric utility notified.",
            reviewed_by=mod.id,
            reviewed_at=now - timedelta(hours=1),
            created_at=now - timedelta(hours=3),
        )
        safety_unverified = SafetyReport(
            neighborhood_id=kebele14.id,
            reporter_id=tigist.id,
            incident_type=SafetyIncidentType.HAZARD,
            severity=SeverityLevel.MEDIUM,
            title="Broken Streetlight & Open Drainage Cover",
            description="Streetlight pole #18 is out and the drainage grate beside the pharmacy corner is displaced. Use caution walking after dark.",
            area_text="Pharmacy Corner, Block 2",
            approx_lat=11.592,
            approx_lng=37.389,
            is_anonymous_public=True,
            verification_status=SafetyVerificationStatus.UNVERIFIED,
            lifecycle_status=SafetyLifecycleStatus.ACTIVE,
            created_at=now - timedelta(minutes=45),
        )
        safety_resolved = SafetyReport(
            neighborhood_id=kebele14.id,
            reporter_id=dawit.id,
            incident_type=SafetyIncidentType.HAZARD,
            severity=SeverityLevel.LOW,
            title="Fallen Tree Branch Blocking Footpath",
            description="Large acacia branch fell across the canal footpath after rain.",
            area_text="Canal Footpath East",
            approx_lat=11.595,
            approx_lng=37.393,
            verification_status=SafetyVerificationStatus.VERIFIED,
            lifecycle_status=SafetyLifecycleStatus.RESOLVED,
            moderator_note="Cleared by Kebele maintenance crew.",
            reviewed_by=mod.id,
            reviewed_at=now - timedelta(days=1),
            created_at=now - timedelta(days=2),
        )
        db.add_all([safety_verified, safety_unverified, safety_resolved])

        # 6. Lost and Found Reports
        lf_found = LostFoundReport(
            neighborhood_id=kebele14.id,
            reporter_id=tigist.id,
            report_type=LostFoundType.FOUND,
            item_category=LostFoundCategory.KEYS,
            title="Found Bunch of House Keys with Blue Keychain",
            description="Found near the Kebele 14 bakery entrance around 08:30 AM. Message me with the number of keys and tag symbol to claim.",
            area_text="Kebele 14 Bakery Junction",
            incident_date=now - timedelta(hours=6),
            ownership_prompt="What symbol is printed on the blue keychain?",
            lifecycle_status=LostFoundStatus.OPEN,
        )
        lf_lost = LostFoundReport(
            neighborhood_id=kebele14.id,
            reporter_id=dawit.id,
            report_type=LostFoundType.LOST,
            item_category=LostFoundCategory.ID_DOCUMENTS,
            title="Lost Kebele Resident ID Card Holder",
            description="Misplaced brown leather card holder between the taxi stand and Block 4. [REDACTED-ID] holder name starts with D.B.",
            area_text="Taxi Stand to Block 4",
            incident_date=now - timedelta(days=1),
            lifecycle_status=LostFoundStatus.OPEN,
        )
        db.add_all([lf_found, lf_lost])

        # 7. Marketplace Listings (classifieds only, ETB)
        mkt_honey = MarketplaceListing(
            neighborhood_id=kebele14.id,
            seller_id=tigist.id,
            listing_type=ListingType.GOODS,
            category="Food & Produce",
            title="Fresh Pure White Honey from Gojjam (1 kg)",
            description="Harvested this week from Dangila, Gojjam. Available in 1 kg glass jars at Block 2 pickup point.",
            price_etb=Decimal("950.00"),
            is_negotiable=False,
            pickup_area="Block 2 near Bakery",
            listing_status=MarketplaceStatus.AVAILABLE,
        )
        mkt_plumber = MarketplaceListing(
            neighborhood_id=kebele14.id,
            seller_id=dawit.id,
            listing_type=ListingType.SERVICE,
            category="Home Repairs",
            title="Licensed Plumbing & Water Tank Installation",
            description="Same-day pipe leak repairs, solar/water-tank valve installation, and bathroom maintenance across Kebele 14.",
            price_etb=Decimal("400.00"),
            is_negotiable=True,
            pickup_area="Kebele 14 Service Center",
            listing_status=MarketplaceStatus.AVAILABLE,
        )
        db.add_all([mkt_honey, mkt_plumber])
        db.flush()

        # 8. Community Events & RSVPs
        event_cleanup = CommunityEvent(
            neighborhood_id=kebele14.id,
            organizer_id=admin.id,
            category=EventCategory.CLEANUP,
            title="Monthly Neighborhood Cleanup & Tree Planting",
            description="Join neighbors and the Kebele office to clean drainage lines and plant 40 native seedlings.",
            venue_name="Kebele 14 Main Square",
            approx_lat=11.594,
            approx_lng=37.391,
            start_at=now + timedelta(days=2, hours=2),
            end_at=now + timedelta(days=2, hours=6),
            status=EventStatus.SCHEDULED,
        )
        event_townhall = CommunityEvent(
            neighborhood_id=kebele14.id,
            organizer_id=admin.id,
            category=EventCategory.MEETING,
            title="Quarterly Kebele 14 Infrastructure & Water Briefing",
            description="Open community briefing on cobblestone roads, water pump schedule, and neighborhood lighting.",
            venue_name="Kebele 14 Assembly Hall",
            start_at=now + timedelta(days=4, hours=4),
            end_at=now + timedelta(days=4, hours=6),
            status=EventStatus.SCHEDULED,
        )
        db.add_all([event_cleanup, event_townhall])
        db.flush()

        db.add_all([
            EventRSVP(event_id=event_cleanup.id, user_id=dawit.id, rsvp_status=RSVPStatus.GOING),
            EventRSVP(event_id=event_cleanup.id, user_id=tigist.id, rsvp_status=RSVPStatus.GOING),
            EventRSVP(event_id=event_townhall.id, user_id=dawit.id, rsvp_status=RSVPStatus.INTERESTED),
        ])

        # 9. Categorized Conversations & Messages
        conv_general = Conversation(
            neighborhood_id=kebele14.id,
            category=ChatCategory.GENERAL,
            title="Sanitation Truck Inquiry",
            is_group=False,
            last_message_at=now - timedelta(minutes=25),
        )
        conv_market = Conversation(
            neighborhood_id=kebele14.id,
            category=ChatCategory.MARKETPLACE,
            title=mkt_honey.title,
            context_type="MARKETPLACE",
            context_id=mkt_honey.id,
            context_title=mkt_honey.title,
            is_group=False,
            last_message_at=now - timedelta(hours=1),
        )
        conv_admin = Conversation(
            neighborhood_id=kebele14.id,
            category=ChatCategory.COORDINATION,
            title="Kebele Admin Notice",
            is_group=False,
            last_message_at=now - timedelta(hours=5),
        )
        db.add_all([conv_general, conv_market, conv_admin])
        db.flush()

        db.add_all([
            ConversationParticipant(conversation_id=conv_general.id, user_id=dawit.id, last_read_at=now - timedelta(hours=1)),
            ConversationParticipant(conversation_id=conv_general.id, user_id=tigist.id, last_read_at=now),
            Message(conversation_id=conv_general.id, sender_id=tigist.id, body="Did anyone see the garbage truck near Block 3 today?", created_at=now - timedelta(minutes=25)),

            ConversationParticipant(conversation_id=conv_market.id, user_id=dawit.id, last_read_at=now),
            ConversationParticipant(conversation_id=conv_market.id, user_id=tigist.id, last_read_at=now - timedelta(hours=2)),
            Message(conversation_id=conv_market.id, sender_id=dawit.id, body="Hi Tigist, is the Gojjam honey still available for pickup this evening?", created_at=now - timedelta(hours=1)),

            ConversationParticipant(conversation_id=conv_admin.id, user_id=dawit.id, last_read_at=now - timedelta(days=1)),
            ConversationParticipant(conversation_id=conv_admin.id, user_id=admin.id, last_read_at=now),
            Message(conversation_id=conv_admin.id, sender_id=admin.id, body="Cleanup tools will be ready at 7:30 AM Saturday at the Kebele store.", created_at=now - timedelta(hours=5)),
        ])

        # 10. Sample Moderation Report, Audit Log & Notifications
        sample_report = ModerationReport(
            neighborhood_id=kebele14.id,
            reporter_id=dawit.id,
            target_type="POST",
            target_id=post_trash.id,
            target_owner_id=tigist.id,
            reason=ReportReason.OTHER,
            details="Sample report in moderation queue for testing Moderator review workflow.",
            status=ReportStatus.OPEN,
        )
        db.add(sample_report)
        db.add(
            AuditLog(
                neighborhood_id=kebele14.id,
                actor_id=admin.id,
                action_type="SEED_INITIALIZED",
                target_type="NEIGHBORHOOD",
                target_id=kebele14.id,
                reason="Initial Kebele 14 seed data provisioned for SeferNet demonstration.",
            )
        )
        db.add_all([
            Notification(
                user_id=dawit.id,
                neighborhood_id=kebele14.id,
                notification_type=NotificationType.OFFICIAL_ANNOUNCEMENT,
                title="Official Notice: Water Supply Schedule Update",
                body="Municipal water pumping for Zone A & B is active today until 5:00 PM.",
                target_type="POST",
                target_id=post_water.id,
            ),
            Notification(
                user_id=dawit.id,
                neighborhood_id=kebele14.id,
                notification_type=NotificationType.SAFETY_ALERT,
                title="Verified Safety Alert: Low-Hanging Power Cable",
                body="Avoid touching poles near Kebele 14 Elementary School Road.",
                target_type="SAFETY",
                target_id=safety_verified.id,
            ),
            Notification(
                user_id=admin.id,
                neighborhood_id=kebele14.id,
                notification_type=NotificationType.MEMBERSHIP,
                title="Pending Membership Request",
                body=f"{unverified.full_name} is awaiting Kebele 14 residency approval.",
                target_type="MEMBERSHIP",
                target_id=kebele14.id,
            ),
        ])

        db.commit()
        creds_text = "\n".join(creds_lines)
        creds_path.write_text(creds_text, encoding="utf-8")
        print(creds_text)
        print(f"Saved credentials file to: {creds_path}")
        return creds_path
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed SeferNet development database.")
    parser.add_argument("--reset", action="store_true", help="Truncate and reseed all tables.")
    args = parser.parse_args()
    seed_database(reset=args.reset)
