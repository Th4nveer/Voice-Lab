import logging
import os
import secrets

from fastapi import FastAPI, Depends, HTTPException, Request, WebSocket, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import APIKeyHeader
from starlette.middleware.base import BaseHTTPMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from dotenv import load_dotenv
from collections import defaultdict
import time

load_dotenv()

from .routers import stt, llm, tts
from .bot import run_bot

# --- Logging ---
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# --- Rate Limiter ---
limiter = Limiter(key_func=get_remote_address)

# --- WebSocket Limits ---
active_ws_connections = defaultdict(int)
ws_connection_timestamps = defaultdict(list)
MAX_CONCURRENT_WS_PER_IP = 1
WS_RATE_LIMIT_PER_MINUTE = 5

async def check_ws_rate_limit(client_ip: str) -> bool:
    return True
    now = time.time()
    # clean up old timestamps
    ws_connection_timestamps[client_ip] = [ts for ts in ws_connection_timestamps[client_ip] if now - ts < 60]
    
    if len(ws_connection_timestamps[client_ip]) >= WS_RATE_LIMIT_PER_MINUTE:
        return False
    
    if active_ws_connections[client_ip] >= MAX_CONCURRENT_WS_PER_IP:
        return False
        
    return True

# --- App ---
app = FastAPI(
    title="Voice Lab API",
    docs_url="/docs" if os.getenv("ENVIRONMENT") != "production" else None,
    redoc_url="/redoc" if os.getenv("ENVIRONMENT") != "production" else None,
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# --- Security Headers Middleware ---
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "microphone=(self)"
        if os.getenv("ENVIRONMENT") == "production":
            response.headers["Strict-Transport-Security"] = (
                "max-age=63072000; includeSubDomains; preload"
            )
        return response

app.add_middleware(SecurityHeadersMiddleware)

# --- CORS ---
# In production, set ALLOWED_ORIGINS env var to your actual domain(s), comma-separated.
# Example: ALLOWED_ORIGINS=https://voicelab.yourdomain.com
_default_origins = "http://localhost:5173,http://127.0.0.1:5173"
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", _default_origins).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-API-Key", "Authorization"],
)

# --- HTTPS Redirect (production only) ---
if os.getenv("ENVIRONMENT") == "production":
    from starlette.middleware.httpsredirect import HTTPSRedirectMiddleware
    app.add_middleware(HTTPSRedirectMiddleware)

# --- API Key Authentication ---
API_KEY_NAME = "X-API-Key"
api_key_header = APIKeyHeader(name=API_KEY_NAME, auto_error=False)

def get_api_key(request: Request, api_key_header: str = Depends(api_key_header)):
    expected_key = os.getenv("BACKEND_API_KEY")
    if not expected_key:
        # Fail closed: reject all requests if no key is configured
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Server misconfiguration",
        )

    # Check header first, then fallback to query param for GET streaming
    key = api_key_header or request.query_params.get("api_key")

    if key and secrets.compare_digest(key, expected_key):
        return key

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or missing API Key",
    )

# --- Routers ---
app.include_router(stt.router, prefix="/api", tags=["stt"], dependencies=[Depends(get_api_key)])
app.include_router(llm.router, prefix="/api", tags=["llm"], dependencies=[Depends(get_api_key)])
app.include_router(tts.router, prefix="/api", tags=["tts"], dependencies=[Depends(get_api_key)])

@app.get("/health")
def health_check():
    return {"status": "ok"}


# --- Real-Time Conversation WebSocket ---
@app.websocket("/ws/conversation")
async def conversation_ws(websocket: WebSocket):
    """WebSocket endpoint for real-time voice conversation.

    Streams PCM16 audio from the browser mic via Pipecat's protobuf protocol,
    then processes through STT → LLM → TTS and streams audio + transcript events back.

    Query params (optional):
        - stt_model: STT model key (default: whisper-1)
        - llm_model: LLM model key (default: gpt-4o)
        - tts_voice: TTS voice key (default: alloy)
    """
    client_ip = websocket.client.host if websocket.client else "unknown"
    
    if not await check_ws_rate_limit(client_ip):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        logger.warning(f"WebSocket rejected for {client_ip} (Rate limit or concurrency limit exceeded)")
        return

    await websocket.accept()
    ws_connection_timestamps[client_ip].append(time.time())
    active_ws_connections[client_ip] += 1
    logger.info(f"WebSocket conversation session started for {client_ip}")

    # Read optional config from query params
    stt_model = websocket.query_params.get("stt_model")
    llm_model = websocket.query_params.get("llm_model")
    tts_model = websocket.query_params.get("tts_model")
    tts_voice = websocket.query_params.get("tts_voice")

    try:
        await run_bot(
            websocket,
            stt_model=stt_model,
            llm_model=llm_model,
            tts_model=tts_model,
            tts_voice=tts_voice,
        )
    except Exception as e:
        logger.exception(f"Conversation pipeline error: {e}")
    finally:
        active_ws_connections[client_ip] -= 1
        if active_ws_connections[client_ip] <= 0:
            del active_ws_connections[client_ip]
        logger.info(f"WebSocket conversation session ended for {client_ip}")


