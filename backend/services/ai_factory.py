import logging
import os
from openai import AsyncOpenAI
import io

logger = logging.getLogger(__name__)

# Standard OpenAI client for fallback/default
openai_client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

async def process_stt_request(provider: str, model: str, audio_bytes: bytes) -> str:
    """
    Unified STT processor. Add new providers (e.g. Deepgram) as 'elif' blocks.
    """
    if provider == "openai":
        # Note: OpenAI's STT create is still synchronous in their SDK for file uploads,
        # but we can wrap it or just use the standard client for now.
        # Actually, AsyncOpenAI does have audio.transcriptions.create!
        
        # We need to pass a file-like object with a filename
        audio_file = ("audio.webm", audio_bytes, "audio/webm")
        transcription = await openai_client.audio.transcriptions.create(
            model=model,
            file=audio_file
        )
        return transcription.text
    
    elif provider == "deepgram":
        # Example placeholder for future expansion
        # from deepgram import Deepgram
        # dg_client = Deepgram(os.getenv("DEEPGRAM_API_KEY"))
        # ...
        raise NotImplementedError("Deepgram STT not yet fully implemented in factory.")
    
    else:
        raise ValueError(f"Unsupported STT provider: {provider}")

async def generate_tts_stream(provider: str, model: str, voice: str, text: str):
    """
    Unified TTS stream generator. Returns an async generator yielding audio chunks.
    """
    if provider == "openai":
        # with_streaming_response ensures we get chunks before the whole file is generated
        async with openai_client.audio.speech.with_streaming_response.create(
            model=model,
            voice=voice,
            input=text
        ) as response:
            async for chunk in response.iter_bytes(chunk_size=4096):
                yield chunk
                
    elif provider == "elevenlabs":
        # Example placeholder for future expansion
        # ...
        raise NotImplementedError("ElevenLabs TTS not yet fully implemented in factory.")
        
    else:
        raise ValueError(f"Unsupported TTS provider: {provider}")
