import logging
import os

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
import litellm
from slowapi import Limiter
from slowapi.util import get_remote_address

from ..config import ALLOWED_LLM_MODELS, get_model_provider

logger = logging.getLogger(__name__)

router = APIRouter()
limiter = Limiter(key_func=get_remote_address)


class LLMRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=10000)
    model: str = "gpt-3.5-turbo"

    @field_validator("model")
    @classmethod
    def validate_model(cls, v):
        if v not in ALLOWED_LLM_MODELS:
            raise ValueError(f"Model must be one of: {ALLOWED_LLM_MODELS}")
        return v


@router.post("/llm")
@limiter.limit("10/minute")
async def process_llm(request: Request, body: LLMRequest):
    try:
        provider = get_model_provider(body.model, "llm")
        litellm_model = f"{provider}/{body.model}"

        response = await litellm.acompletion(
            model=litellm_model,
            messages=[{"role": "user", "content": body.text}],
        )
        return {"text": response.choices[0].message.content}
    except Exception as e:
        logger.exception("LLM processing failed")
        raise HTTPException(status_code=500, detail="LLM processing failed")
