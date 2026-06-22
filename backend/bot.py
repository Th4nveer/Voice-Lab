"""
Pipecat voice agent for real-time conversational AI.

This module defines the voice pipeline using Pipecat with ProtobufFrameSerializer:
  Browser Mic → Transport (WebSocket/Protobuf) → VAD (Silero) → STT → LLM → TTS → Transport → Browser Speaker

It supports swapping STT, LLM, and TTS providers at session start via query params.
"""

import json
import logging
import os

from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.runner import PipelineRunner
from pipecat.pipeline.task import PipelineParams, PipelineTask
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.aggregators.llm_response_universal import LLMContextAggregatorPair
from pipecat.frames.frames import TranscriptionFrame, TextFrame, EndFrame
from pipecat.processors.frame_processor import FrameProcessor
from pipecat.serializers.protobuf import ProtobufFrameSerializer
from pipecat.transports.websocket.fastapi import (
    FastAPIWebsocketParams,
    FastAPIWebsocketTransport,
)
from pipecat.processors.audio.vad_processor import VADProcessor
from pipecat.processors.aggregators.sentence import SentenceAggregator

# --- Service imports (OpenAI always available) ---
from pipecat.services.openai.llm import OpenAILLMService
from pipecat.services.openai.stt import OpenAISTTService
from pipecat.services.openai.tts import OpenAITTSService

logger = logging.getLogger(__name__)

# --- Default Configuration ---
DEFAULT_STT_MODEL = "whisper-1"
DEFAULT_LLM_MODEL = "gpt-4o"
DEFAULT_TTS_MODEL = "tts-1"
DEFAULT_TTS_VOICE = "alloy"
DEFAULT_SYSTEM_PROMPT = (
    "You are a helpful and friendly voice assistant called Voice Lab. "
    "Keep your responses concise, conversational, and under 3 sentences "
    "unless the user asks for a detailed explanation. "
    "Be warm and natural in your tone."
)


def create_stt_service(provider: str, model: str):
    """Create an STT service based on provider selection."""
    if provider == "openai":
        api_key = os.getenv("OPENAI_API_KEY")
        return OpenAISTTService(api_key=api_key, model=model)

    # Deepgram (optional — requires pipecat-ai[deepgram] and DEEPGRAM_API_KEY)
    if provider == "deepgram":
        try:
            from pipecat.services.deepgram.stt import DeepgramSTTService
            api_key = os.getenv("DEEPGRAM_API_KEY")
            if not api_key:
                raise ValueError("DEEPGRAM_API_KEY not set")
            return DeepgramSTTService(api_key=api_key, model=model)
        except ImportError:
            logger.warning("Deepgram not installed, falling back to OpenAI STT")
            return create_stt_service("openai", DEFAULT_STT_MODEL)

    raise ValueError(f"Unknown STT provider: {provider}")


def create_llm_service(provider: str, model: str):
    """Create an LLM service based on provider selection."""
    if provider == "openai":
        api_key = os.getenv("OPENAI_API_KEY")
        return OpenAILLMService(
            api_key=api_key,
            settings=OpenAILLMService.Settings(model=model),
        )

    # Anthropic (optional — requires pipecat-ai[anthropic] and ANTHROPIC_API_KEY)
    if provider == "anthropic":
        try:
            from pipecat.services.anthropic.llm import AnthropicLLMService
            api_key = os.getenv("ANTHROPIC_API_KEY")
            if not api_key:
                raise ValueError("ANTHROPIC_API_KEY not set")
            return AnthropicLLMService(
                api_key=api_key,
                settings=AnthropicLLMService.Settings(model=model),
            )
        except ImportError:
            logger.warning("Anthropic not installed, falling back to OpenAI LLM")
            return create_llm_service("openai", DEFAULT_LLM_MODEL)

    # Google Gemini (optional — requires pipecat-ai[google] and GOOGLE_API_KEY)
    if provider == "google":
        try:
            from pipecat.services.google.llm import GoogleLLMService
            api_key = os.getenv("GOOGLE_API_KEY")
            if not api_key:
                raise ValueError("GOOGLE_API_KEY not set")
            return GoogleLLMService(
                api_key=api_key,
                settings=GoogleLLMService.Settings(model=model),
            )
        except ImportError:
            logger.warning("Google not installed, falling back to OpenAI LLM")
            return create_llm_service("openai", DEFAULT_LLM_MODEL)

    raise ValueError(f"Unknown LLM provider: {provider}")


def create_tts_service(provider: str, voice: str, model: str):
    """Create a TTS service based on provider selection."""
    if provider == "openai":
        api_key = os.getenv("OPENAI_API_KEY")
        return OpenAITTSService(
            api_key=api_key,
            settings=OpenAITTSService.Settings(voice=voice, model=model),
        )

    # ElevenLabs (optional — requires pipecat-ai[elevenlabs] and ELEVENLABS_API_KEY)
    if provider == "elevenlabs":
        try:
            from pipecat.services.elevenlabs.tts import ElevenLabsTTSService
            api_key = os.getenv("ELEVENLABS_API_KEY")
            if not api_key:
                raise ValueError("ELEVENLABS_API_KEY not set")
            return ElevenLabsTTSService(
                api_key=api_key,
                voice_id=voice,
            )
        except ImportError:
            logger.warning("ElevenLabs not installed, falling back to OpenAI TTS")
            return create_tts_service("openai", DEFAULT_TTS_VOICE, DEFAULT_TTS_MODEL)

    raise ValueError(f"Unknown TTS provider: {provider}")


# --- Provider/model mapping ---
# Maps model IDs to (provider, actual_model_id) tuples
STT_MODEL_MAP = {
    "whisper-1": ("openai", "whisper-1"),
    "deepgram-nova-3": ("deepgram", "nova-3"),
}

LLM_MODEL_MAP = {
    "gpt-4o": ("openai", "gpt-4o"),
    "gpt-3.5-turbo": ("openai", "gpt-3.5-turbo"),
    "claude-sonnet-4": ("anthropic", "claude-sonnet-4-20250514"),
    "gemini-2.5-flash": ("google", "gemini-2.5-flash"),
}

TTS_MODEL_MAP = {
    "tts-1": ("openai", "tts-1"),
    "tts-1-hd": ("openai", "tts-1-hd"),
}

TTS_VOICE_MAP = {
    # OpenAI voices
    "alloy": ("openai", "alloy"),
    "echo": ("openai", "echo"),
    "fable": ("openai", "fable"),
    "onyx": ("openai", "onyx"),
    "nova": ("openai", "nova"),
    "shimmer": ("openai", "shimmer"),
}


class TranscriptForwarder(FrameProcessor):
    """Intercepts transcript frames and sends them as JSON text messages
    to the browser via the WebSocket transport for real-time display."""

    def __init__(self, transport: FastAPIWebsocketTransport):
        super().__init__()
        self._transport = transport

    async def process_frame(self, frame, direction):
        await super().process_frame(frame, direction)

        # Forward user transcription to the frontend
        if isinstance(frame, TranscriptionFrame):
            await self._send_event("user_transcript", frame.text)

        # Forward LLM text tokens to the frontend
        if isinstance(frame, TextFrame):
            await self._send_event("assistant_text", frame.text)

        # Always pass frames downstream
        await self.push_frame(frame, direction)

    async def _send_event(self, event_type: str, text: str):
        """Send a JSON event over the WebSocket text channel."""
        try:
            msg = json.dumps({"type": event_type, "text": text})
            if self._transport._client and self._transport._client._websocket:
                await self._transport._client._websocket.send_text(msg)
        except Exception as e:
            logger.warning(f"Failed to send transcript event: {e}")


async def run_bot(
    websocket,
    stt_model=None,
    llm_model=None,
    tts_model=None,
    tts_voice=None,
    system_prompt=None,
):
    """Create and run a Pipecat voice pipeline for a single WebSocket session.

    Args:
        websocket: The FastAPI WebSocket connection.
        stt_model: STT model key from STT_MODEL_MAP (default: whisper-1).
        llm_model: LLM model key from LLM_MODEL_MAP (default: gpt-4o).
        tts_model: TTS model key from TTS_MODEL_MAP (default: tts-1).
        tts_voice: TTS voice key from TTS_VOICE_MAP (default: alloy).
        system_prompt: Optional system prompt for the LLM.
    """
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        logger.error("OPENAI_API_KEY not set")
        return

    _system_prompt = system_prompt or DEFAULT_SYSTEM_PROMPT

    # --- Resolve model selections ---
    stt_provider, stt_model_id = STT_MODEL_MAP.get(
        stt_model or DEFAULT_STT_MODEL, ("openai", DEFAULT_STT_MODEL)
    )
    llm_provider, llm_model_id = LLM_MODEL_MAP.get(
        llm_model or DEFAULT_LLM_MODEL, ("openai", DEFAULT_LLM_MODEL)
    )
    _, tts_model_id = TTS_MODEL_MAP.get(
        tts_model or DEFAULT_TTS_MODEL, ("openai", DEFAULT_TTS_MODEL)
    )
    tts_provider, tts_voice_id = TTS_VOICE_MAP.get(
        tts_voice or DEFAULT_TTS_VOICE, ("openai", DEFAULT_TTS_VOICE)
    )

    logger.info(
        "Pipeline config: STT=%s/%s, LLM=%s/%s, TTS=%s/%s (Voice: %s)",
        stt_provider, stt_model_id,
        llm_provider, llm_model_id,
        tts_provider, tts_model_id, tts_voice_id,
    )

    # --- Transport ---
    transport = FastAPIWebsocketTransport(
        websocket=websocket,
        params=FastAPIWebsocketParams(
            audio_in_enabled=True,
            audio_in_sample_rate=16000,
            audio_out_enabled=True,
            audio_out_sample_rate=16000,
            add_wav_header=False,
            serializer=ProtobufFrameSerializer(),
        ),
    )

    # --- VAD & Context ---
    vad = VADProcessor(
        vad_analyzer=SileroVADAnalyzer(),
        audio_idle_timeout=0.5
    )

    # --- AI Services ---
    stt = create_stt_service(stt_provider, stt_model_id)
    llm = create_llm_service(llm_provider, llm_model_id)
    tts = create_tts_service(tts_provider, tts_voice_id, tts_model_id)

    # --- Conversation Context (multi-turn) ---
    messages = [{"role": "system", "content": _system_prompt}]
    context = LLMContext(messages=messages)
    context_aggregator = LLMContextAggregatorPair(context)

    # --- Sentence Aggregation ---
    sentence_aggregator = SentenceAggregator()

    # --- Transcript forwarding ---
    transcript_forwarder = TranscriptForwarder(transport)

    # --- Pipeline ---
    pipeline = Pipeline(
        [
            transport.input(),              # WebSocket audio in (Protobuf)
            vad,                            # VAD Processor
            stt,                            # Speech-to-Text
            transcript_forwarder,           # Intercept & forward transcripts
            context_aggregator.user(),      # Accumulate user messages
            llm,                            # LLM inference
            sentence_aggregator,            # Aggregate tokens to sentences
            tts,                            # Text-to-Speech
            transport.output(),             # WebSocket audio out (Protobuf)
            context_aggregator.assistant(), # Accumulate assistant messages
        ]
    )

    task = PipelineTask(
        pipeline,
        params=PipelineParams(allow_interruptions=False),
    )

    @transport.event_handler("on_client_connected")
    async def on_connected(transport, client):
        logger.info("Client connected to conversation pipeline")

    @transport.event_handler("on_client_disconnected")
    async def on_disconnected(transport, client):
        logger.info("Client disconnected from conversation pipeline")
        await task.queue_frame(EndFrame())

    runner = PipelineRunner()
    await runner.run(task)
