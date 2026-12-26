from pathlib import Path
import uuid
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.database import get_db
from app.core.permissions import get_current_user
from app.core.security import JWTError, decode_token
from app.core.storage import save_uploaded_image
from app.models.enums import AccountStatus
from app.models.governance import MediaAttachment
from app.models.user import User

router = APIRouter(prefix="/api/v1/media", tags=["Media Uploads"])
_bearer = HTTPBearer(auto_error=False)


def _authorize_media_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    token: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> User:
    raw_token = credentials.credentials if credentials else token
    if not raw_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required to access media.")
    try:
        payload = decode_token(raw_token)
        if payload.get("type") != "access" or not payload.get("sub"):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid access token.")
        user_id = uuid.UUID(payload["sub"])
    except (JWTError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token.")

    user = db.get(User, user_id)
    if not user or user.account_status in (AccountStatus.SUSPENDED, AccountStatus.BANNED):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Media access denied.")
    return user


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_image(
    file: UploadFile = File(...),
    entity_type: str | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    url, mime_type, size_bytes = await save_uploaded_image(file)
    media = MediaAttachment(
        uploader_id=user.id,
        entity_type=entity_type,
        url=url,
        mime_type=mime_type,
        size_bytes=size_bytes,
    )
    db.add(media)
    db.commit()
    db.refresh(media)
    return {"id": str(media.id), "url": media.url, "mime_type": media.mime_type, "size_bytes": media.size_bytes}


@router.get("/files/{filename}")
def get_authorized_media_file(
    filename: str,
    user: User = Depends(_authorize_media_user),
    db: Session = Depends(get_db),
):
    safe_name = Path(filename).name
    if safe_name != filename or ".." in filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid filename.")

    settings = get_settings()
    file_path = settings.upload_path / safe_name
    if not file_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media file not found.")

    record = db.scalars(
        select(MediaAttachment).where(MediaAttachment.url == f"/api/v1/media/files/{safe_name}")
    ).first()
    media_type = record.mime_type if record else "application/octet-stream"
    return FileResponse(path=str(file_path), media_type=media_type)
