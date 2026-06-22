import json
import os
from pathlib import Path

# Resolve path to src/config/models.json
CONFIG_PATH = Path(__file__).parent.parent / "src" / "config" / "models.json"

try:
    with open(CONFIG_PATH, "r") as f:
        MODELS_CONFIG = json.load(f)
except FileNotFoundError:
    raise RuntimeError(f"Could not find models.json at {CONFIG_PATH}")

ALLOWED_LLM_MODELS = {m["id"] for m in MODELS_CONFIG.get("LLM_MODELS", [])}
ALLOWED_STT_MODELS = {m["id"] for m in MODELS_CONFIG.get("STT_MODELS", [])}
ALLOWED_TTS_MODELS = {m["id"] for m in MODELS_CONFIG.get("TTS_MODELS", [])}
ALLOWED_TTS_VOICES = {v["id"] for voices in MODELS_CONFIG.get("TTS_VOICES", {}).values() for v in voices}

def get_model_provider(model_id: str, model_type: str) -> str:
    """Return the provider for a given model ID (e.g. 'openai', 'deepgram', 'anthropic')."""
    key = f"{model_type.upper()}_MODELS"
    for m in MODELS_CONFIG.get(key, []):
        if m["id"] == model_id:
            return m["provider"]
    return "openai" # safe fallback
