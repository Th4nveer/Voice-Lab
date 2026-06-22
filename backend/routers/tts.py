import io
import logging
import os

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from slowapi import Limiter
from slowapi.util import get_remote_address

from ..config import ALLOWED_TTS_MODELS, ALLOWED_TTS_VOICES, get_model_provider
from ..services.ai_factory import process_stt_request, generate_tts_stream

logger = logging.getLogger(__name__)

router = APIRouter()
limiter = Limiter(key_func=get_remote_address)


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4096)
    voice: str = "alloy"
    model: str = "tts-1"

    @field_validator("model")
    @classmethod
    def validate_model(cls, v):
        if v not in ALLOWED_TTS_MODELS:
            raise ValueError(f"Model must be one of: {ALLOWED_TTS_MODELS}")
        return v

    @field_validator("voice")
    @classmethod
    def validate_voice(cls, v):
        if v not in ALLOWED_TTS_VOICES:
            raise ValueError(f"Voice must be one of: {ALLOWED_TTS_VOICES}")
        return v


@router.post("/tts")
@limiter.limit("10/minute")
async def process_tts(request: Request, body: TTSRequest):
    try:
        provider = get_model_provider(body.model, "tts")
        
        # Collect chunks from the generator and combine into one payload for the legacy POST route
        audio_chunks = bytearray()
        async for chunk in generate_tts_stream(provider, body.model, body.voice, body.text):
            audio_chunks.extend(chunk)

        audio_data = io.BytesIO(audio_chunks)
        return StreamingResponse(audio_data, media_type="audio/mpeg")
    except Exception as e:
        logger.exception("TTS processing failed")
        raise HTTPException(status_code=500, detail="Text-to-speech processing failed")

@router.get("/tts_stream")
@limiter.limit("20/minute")
async def stream_tts(request: Request, text: str, voice: str = "alloy", model: str = "tts-1"):
    if model not in ALLOWED_TTS_MODELS:
        raise HTTPException(status_code=400, detail="Invalid model")
    if voice not in ALLOWED_TTS_VOICES:
        raise HTTPException(status_code=400, detail="Invalid voice")
    if len(text) < 1 or len(text) > 4096:
        raise HTTPException(status_code=400, detail="Text length must be between 1 and 4096")

    async def iterfile():
        try:
            provider = get_model_provider(model, "tts")
            async for chunk in generate_tts_stream(provider, model, voice, text):
                yield chunk
        except Exception as e:
            logger.exception("TTS streaming generator failed")

    return StreamingResponse(iterfile(), media_type="audio/mpeg")
