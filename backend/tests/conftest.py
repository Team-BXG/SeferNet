from datetime import datetime, timedelta, timezone
import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limiter
from app.core.security import hash_password
from app.models import (
    AccountStatus,
    Base,
    CommunityMembership,
    MembershipRole,
    Neighborhood,
    User,
    UserPreference,
    VerificationStatus,
)
from main import app

settings = get_settings()
TEST_DB_URL = os.environ.get("TEST_DATABASE_URL", settings.TEST_DATABASE_URL)

test_engine = create_engine(TEST_DB_URL, pool_pre_ping=True, future=True)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(scope="session", autouse=True)
def setup_test_schema():
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)


@pytest.fixture(autouse=True)
def clean_db():
    rate_limiter.reset()
    with test_engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE TABLE audit_logs, moderation_reports, notifications, messages, "
                "conversation_participants, conversations, event_rsvps, community_events, "
                "marketplace_listings, lost_found_reports, safety_reports, coordination_responses, "
                "coordination_notices, reactions, comments, community_posts, "
                "community_memberships, neighborhoods, media_attachments, password_reset_tokens, "
                "refresh_tokens, user_blocks, user_preferences, users RESTART IDENTITY CASCADE"
            )
        )
    yield


@pytest.fixture
def db():
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(db):
    def override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def seeded_world(db):
    k14 = Neighborhood(name="Kebele 14", city="Bahir Dar", region="Amhara")
    k07 = Neighborhood(name="Kebele 07", city="Bahir Dar", region="Amhara")
    db.add_all([k14, k07])
    db.flush()

    def make_user(name, email, phone, role, status=AccountStatus.ACTIVE, ver=VerificationStatus.APPROVED, neigh=k14):
        u = User(
            full_name=name,
            email=email,
            phone_number=phone,
            password_hash=hash_password("StrongPass123!"),
            account_status=status,
        )
        db.add(u)
        db.flush()
        db.add(UserPreference(user_id=u.id))
        if neigh is not None:
            db.add(
                CommunityMembership(
                    user_id=u.id,
                    neighborhood_id=neigh.id,
                    role=role,
                    verification_status=ver,
                    is_primary=True,
                )
            )
        return u

    admin = make_user("Admin User", "admin@test.et", "+251900000001", MembershipRole.NEIGHBORHOOD_ADMIN)
    mod = make_user("Mod User", "mod@test.et", "+251900000002", MembershipRole.MODERATOR)
    coord = make_user("Coord User", "coord@test.et", "+251900000003", MembershipRole.COORDINATOR)
    res1 = make_user("Resident One", "res1@test.et", "+251900000004", MembershipRole.RESIDENT)
    res2 = make_user("Resident Two", "res2@test.et", "+251900000005", MembershipRole.RESIDENT)
    unv = make_user(
        "Unverified User",
        "unv@test.et",
        "+251900000006",
        MembershipRole.RESIDENT,
        status=AccountStatus.UNVERIFIED,
        ver=VerificationStatus.PENDING,
    )
    k07_res = make_user("K07 User", "k07@test.et", "+251900000007", MembershipRole.RESIDENT, neigh=k07)
    db.commit()
    return {
        "k14": k14,
        "k07": k07,
        "admin": admin,
        "mod": mod,
        "coord": coord,
        "res1": res1,
        "res2": res2,
        "unv": unv,
        "k07_res": k07_res,
    }


def login_headers(client: TestClient, identifier: str, password: str = "StrongPass123!") -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"identifier": identifier, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
