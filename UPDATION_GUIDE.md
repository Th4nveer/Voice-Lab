# Voice Lab: Comprehensive Model Update Guide

Because Voice Lab uses a **Single Source of Truth** (`models.json`) for models and **LiteLLM** for LLM routing, adding new models is extremely straightforward. 

However, because the application features both a **Playground** (REST APIs) and a **Live Voice Bot** (Pipecat WebSockets), there are specific rules for what needs to be updated depending on what you are adding.

---

## 🧠 Core Concepts: LiteLLM vs. Pipecat

To understand *how* to update the system, you must first understand the two different "translators" we use:

1. **LiteLLM (Used in the LLM Playground):**
   LiteLLM is a universal translator for *text models* only. It automatically translates requests for 100+ providers (OpenAI, Gemini, Anthropic, Groq). Because it handles everything under the hood, you **never** have to write Python code or import SDKs when adding a new LLM to the Playground.

2. **Pipecat & AI Factory (Used for Audio & Live Voice Bot):**
   There is no "LiteLLM" equivalent for audio (STT/TTS) or live WebSocket streaming. Because Deepgram, ElevenLabs, OpenAI Voice, and Google all have completely different APIs and streaming protocols, you **must** write specific Python code (`elif` blocks) and `pip install` their specific SDKs when bringing in a new audio company.

---

## 🛠️ When is a `pip install` needed?

You will ONLY need to run a `pip install` in the following two scenarios:

1. **Adding a completely NEW provider to the Live Voice Bot (`bot.py`)**
   The Live Voice Bot runs on Pipecat, which requires specialized WebSocket wrappers for every company. 
   *(Example: If you want your live bot to use Google Gemini, you must run `pip install pipecat-ai[google]`)*.

2. **Adding a completely NEW STT or TTS company to the Playground (`ai_factory.py`)**
   You must install that specific company's official Python SDK to process their audio requests in the Playground.
   *(Example: If you want to use Deepgram STT, you must run `pip install deepgram-sdk`)*.

**When is a `pip install` NOT needed? ❌**
- Adding a new LLM to the Playground (LiteLLM handles this out-of-the-box).
- Adding a new version of a model from a company you *already* installed (e.g., if OpenAI releases `gpt-5` or `whisper-2`, you just update `models.json`—no pip install needed!).

---

## Scenario A: A supported provider releases a new model
*(Example: OpenAI releases `gpt-5`, Anthropic releases `claude-4`, or OpenAI releases `tts-2`)*

This is the easiest scenario. You do **not** need to touch any Python code or run any `pip install`s.

1. Open **`src/config/models.json`**.
2. Find the relevant array (e.g., `LLM_MODELS`, `TTS_MODELS`, or `STT_MODELS`).
3. Add a new JSON object for the model. 
   - **For LLMs**: Ensure the `id` uses the LiteLLM format (e.g., `gpt-4o`).
   - **For STT/TTS**: Ensure the `id` matches what the provider expects.
4. Save the file.

**That's it!** Both the UI dropdowns and the Backend security validation will automatically update to include your new model.

---

## Scenario B: Adding a completely NEW LLM Provider
*(Example: You want to add Groq or Mistral)*

Because it's an LLM, the Playground works automatically, but the Live Voice Bot needs a Pipecat update.

1. **Add API Key:** Open your `backend/.env` file and add their API key (e.g., `GROQ_API_KEY=your_key`).
2. **Update Registry:** Open `src/config/models.json` and add the model to the `LLM_MODELS` array. 
   *(Example: `{ "id": "llama3-70b-8192", "name": "Llama 3 70B", "provider": "groq" }`)*
3. **Install Pipecat Wrapper:** Run `pip install pipecat-ai[groq]` in your terminal.
4. **Update the Live Voice Bot (`bot.py`):**
   Open `backend/bot.py` and locate `create_llm_service()`. Add an `elif` block for the new provider:
   ```python
   elif provider == "groq":
       from pipecat.services.groq.llm import GroqLLMService
       return GroqLLMService(
           api_key=os.getenv("GROQ_API_KEY"),
           settings=GroqLLMService.Settings(model=model),
       )
   ```

---

## Scenario C: Adding a completely NEW STT or TTS Provider
*(Example: You want to add Deepgram STT or ElevenLabs TTS)*

Because there is no "LiteLLM for audio", you must update **both** the Playground factory and the Live Voice Bot.

1. **Add API Key:** Open your `backend/.env` file and add their API key.
2. **Update Registry:** Open `src/config/models.json` and add the model to the `STT_MODELS` or `TTS_MODELS` array. (If it's TTS, also add its voices to `TTS_VOICES`).
3. **Install SDKs:** Run `pip install deepgram-sdk` (for the Playground) AND `pip install pipecat-ai[deepgram]` (for the Live Bot).
4. **Update the Playground Factory (`ai_factory.py`):**
   Open `backend/services/ai_factory.py`. Inside `process_stt_request` (or `generate_tts_stream`), add an `elif` block using their official Python SDK.
   ```python
   elif provider == "deepgram":
       client = Deepgram(os.getenv("DEEPGRAM_API_KEY"))
       response = client.listen.rest.v("1").transcribe_file(...)
       return response.text
   ```
5. **Update the Live Voice Bot (`bot.py`):**
   Open `backend/bot.py` and locate `create_stt_service()` (or `create_tts_service`). Add an `elif` block returning their Pipecat wrapper:
   ```python
   elif provider == "deepgram":
       from pipecat.services.deepgram.stt import DeepgramSTTService
       return DeepgramSTTService(
           api_key=os.getenv("DEEPGRAM_API_KEY"),
           model=model
       )
   ```

> [!TIP]
> **A simple rule to remember for adding code:**
> You will **never** need to modify any frontend React components, any API routing files, or any security files. In terms of `.py` code, **`ai_factory.py`** and **`bot.py`** are the *only* two files you will ever need to touch.

---

## Scenario D: Adding a new Voice to an existing TTS Provider
*(Example: OpenAI releases a new voice called `shimmer-pro` or you want to add an ElevenLabs cloned voice)*

Because the provider is already installed and coded, this is exactly as easy as Scenario A. You only need to update the configuration file.

1. Open **`src/config/models.json`**.
2. Locate the `TTS_VOICES` dictionary at the bottom.
3. Find the array for the provider (e.g., `"openai"` or `"elevenlabs"`).
4. Add a new JSON object for the voice:
   ```json
   "TTS_VOICES": {
     "openai": [
       { "id": "alloy", "name": "Alloy (Neutral, versatile)" },
       { "id": "shimmer-pro", "name": "Shimmer Pro (New!)" }
     ]
   }
   ```
5. Save the file.

The UI dropdown will immediately populate with the new voice whenever that provider is selected!
