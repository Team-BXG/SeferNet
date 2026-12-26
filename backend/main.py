from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import get_settings
from app.routers import (
    admin,
    ai,
    auth,
    coordination,
    events,
    lost_found,
    marketplace,
    media,
    messaging,
    moderation,
    neighborhoods,
    notifications,
    posts,
    safety,
    search,
    users,
)

settings = get_settings()

app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="SeferNet Hyper-Local Digital Neighborhood & Community Coordination Platform API",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(neighborhoods.router)
app.include_router(posts.router)
app.include_router(coordination.router)
app.include_router(safety.router)
app.include_router(lost_found.router)
app.include_router(marketplace.router)
app.include_router(events.router)
app.include_router(messaging.router)
app.include_router(notifications.router)
app.include_router(moderation.router)
app.include_router(admin.router)
app.include_router(search.router)
app.include_router(media.router)
app.include_router(ai.router)


@app.get("/", tags=["Health"])
def read_root():
    return {"service": "SeferNet API", "status": "ok", "docs": "/docs"}


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "healthy"}
