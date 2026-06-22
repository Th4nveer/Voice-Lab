import logging
import os
import tempfile
import uuid

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Request
from slowapi import Limiter
from slowapi.util import get_remote_address

from ..config import ALLOWED_STT_MODELS, get_model_provider
from ..services.ai_factory import process_stt_request

logger = logging.getLogger(__name__)

router = APIRouter()
limiter = Limiter(key_func=get_remote_address)

# --- Security: Upload constraints ---
ALLOWED_AUDIO_TYPES = {
    "audio/webm", "audio/mpeg", "audio/mp3", "audio/wav",
    "audio/ogg", "audio/flac", "audio/x-wav", "audio/mp4",
}
MAX_FILE_SIZE_MB = 25  # OpenAI Whisper hard limit


@router.post("/stt")
@limiter.limit("10/minute")
async def process_stt(
    request: Request,
    model: str = Form(...),
    file: UploadFile = File(...)
):
    # Validate model
    if model not in ALLOWED_STT_MODELS:
        raise HTTPException(400, f"Model must be one of: {ALLOWED_STT_MODELS}")

    # Validate content type
    if file.content_type not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(
            400,
            f"Unsupported file type: {file.content_type}. "
            f"Allowed: {', '.join(sorted(ALLOWED_AUDIO_TYPES))}"
        )

    # Read and validate file size
    content = await file.read()
    max_bytes = MAX_FILE_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(413, f"File too large. Maximum size is {MAX_FILE_SIZE_MB}MB.")

    try:
        provider = get_model_provider(model, "stt")
        text = await process_stt_request(provider, model, content)
        return {"text": text}
    except Exception as e:
        logger.exception("STT processing failed")
        raise HTTPException(status_code=500, detail="Speech-to-text processing failed")
