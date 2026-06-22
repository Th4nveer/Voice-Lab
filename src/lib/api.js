import { STT_MODELS, LLM_MODELS, TTS_MODELS } from '../config/models';

const API_KEY = import.meta.env.VITE_BACKEND_API_KEY;

const getHeaders = (isFormData = false) => {
  const headers = {
    'X-API-Key': API_KEY || ''
  };
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
};

/**
 * Helper to find provider for a given model ID from our config.
 */
const getProvider = (modelId, modelList) => {
  const modelInfo = modelList.find(m => m.id === modelId);
  if (!modelInfo) throw new Error(`Model ${modelId} not found in configuration.`);
  return modelInfo.provider;
};

export async function processSTT(audioFile, modelId = 'whisper-1') {
  const formData = new FormData();
  formData.append('file', audioFile);
  formData.append('model', modelId);

  const res = await fetch('/api/stt', {
    method: 'POST',
    headers: getHeaders(true),
    body: formData
  });
  if (!res.ok) throw new Error(`STT Error: ${await res.text()}`);
  const data = await res.json();
  return data.text;
}

export async function processLLM(text, modelId = 'gpt-3.5-turbo') {
  const res = await fetch('/api/llm', {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ text, model: modelId })
  });
  if (!res.ok) throw new Error(`LLM Error: ${await res.text()}`);
  const data = await res.json();
  return data.text;
}

export async function processTTS(text, voiceId = 'alloy', modelId = 'tts-1') {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ text, voice: voiceId, model: modelId })
  });
  if (!res.ok) throw new Error(`TTS Error: ${await res.text()}`);
  return await res.arrayBuffer();
}
