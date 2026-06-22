import { useState, useRef, useCallback, useEffect } from 'react';
import { PipecatClient } from '@pipecat-ai/client-js';
import {
  WebSocketTransport,
  ProtobufFrameSerializer,
} from '@pipecat-ai/websocket-transport';

/**
 * Custom hook for real-time voice conversation using Pipecat's
 * WebSocket transport with ProtobufFrameSerializer.
 *
 * Handles:
 * - PipecatClient connection lifecycle
 * - Microphone capture (handled by the SDK)
 * - Audio playback (handled by the SDK)
 * - Receiving real-time transcript events
 * - Status tracking (listening, thinking, speaking)
 */

export function useConversation() {
  const [status, setStatus] = useState('disconnected');
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState(null);

  const clientRef = useRef(null);
  const currentAssistantTextRef = useRef('');

  // Cleanup
  const cleanup = useCallback(async () => {
    if (clientRef.current) {
      try {
        await clientRef.current.disconnect();
      } catch (e) {
        // Ignore disconnect errors during cleanup
      }
      clientRef.current = null;
    }
    currentAssistantTextRef.current = '';
  }, []);

  // Connect
  const connect = useCallback(async (options = {}) => {
    const { sttModel, llmModel, ttsModel, ttsVoice } = options;

    setError(null);
    setStatus('connecting');
    setMessages([]);
    currentAssistantTextRef.current = '';

    try {
      // Build the WebSocket URL
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams();
      if (sttModel) params.set('stt_model', sttModel);
      if (llmModel) params.set('llm_model', llmModel);
      if (ttsModel) params.set('tts_model', ttsModel);
      if (ttsVoice) params.set('tts_voice', ttsVoice);
      const queryString = params.toString();
      const wsUrl = `${wsProtocol}//${window.location.host}/ws/conversation${queryString ? '?' + queryString : ''}`;

      // Create PipecatClient with WebSocket transport
      const pcClient = new PipecatClient({
        transport: new WebSocketTransport({
          serializer: new ProtobufFrameSerializer(),
          recorderSampleRate: 16000,
          playerSampleRate: 16000,
        }),
        enableMic: true,
        enableCam: false,
        callbacks: {
          onConnected: () => {
            setStatus('listening');
          },
          onDisconnected: () => {
            setStatus('disconnected');
          },
          onError: (message) => {
            console.error('Pipecat error:', message);
            setError(message?.data?.message || 'Connection error');
          },
          onUserStartedSpeaking: () => {
            setStatus('listening');
          },
          onUserStoppedSpeaking: () => {
            setStatus('thinking');
          },
          onBotStartedSpeaking: () => {
            setStatus('speaking');
          },
          onBotStoppedSpeaking: () => {
            setStatus('listening');
            // Finalize assistant message
            if (currentAssistantTextRef.current) {
              setMessages(prev => {
                const updated = [...prev];
                if (updated.length > 0 && updated[updated.length - 1].role === 'assistant') {
                  updated[updated.length - 1] = {
                    ...updated[updated.length - 1],
                    streaming: false,
                  };
                }
                return updated;
              });
              currentAssistantTextRef.current = '';
            }
          },
          onUserTranscript: (data) => {
            if (!data.text || !data.text.trim()) return;
            if (data.final) {
              setMessages(prev => {
                const updated = [...prev];
                // Update existing pending user message or add new one
                if (
                  updated.length > 0 &&
                  updated[updated.length - 1].role === 'user' &&
                  updated[updated.length - 1].pending
                ) {
                  updated[updated.length - 1] = {
                    role: 'user',
                    text: data.text,
                    pending: false,
                  };
                } else {
                  updated.push({
                    role: 'user',
                    text: data.text,
                    pending: false,
                  });
                }
                return updated;
              });
            } else {
              // Partial transcript — show as pending
              setMessages(prev => {
                const updated = [...prev];
                if (
                  updated.length > 0 &&
                  updated[updated.length - 1].role === 'user' &&
                  updated[updated.length - 1].pending
                ) {
                  updated[updated.length - 1] = {
                    role: 'user',
                    text: data.text,
                    pending: true,
                  };
                } else {
                  updated.push({
                    role: 'user',
                    text: data.text,
                    pending: true,
                  });
                }
                return updated;
              });
            }
          },
          onBotLlmText: (data) => {
            // Streaming LLM tokens
            currentAssistantTextRef.current += data.text;
            const fullText = currentAssistantTextRef.current;

            setMessages(prev => {
              const updated = [...prev];
              if (
                updated.length > 0 &&
                updated[updated.length - 1].role === 'assistant' &&
                updated[updated.length - 1].streaming
              ) {
                updated[updated.length - 1] = {
                  role: 'assistant',
                  text: fullText,
                  streaming: true,
                };
              } else {
                updated.push({
                  role: 'assistant',
                  text: fullText,
                  streaming: true,
                });
              }
              return updated;
            });
          },
          onBotLlmStopped: () => {
            // LLM finished generating
            setMessages(prev => {
              const updated = [...prev];
              if (
                updated.length > 0 &&
                updated[updated.length - 1].role === 'assistant'
              ) {
                updated[updated.length - 1] = {
                  ...updated[updated.length - 1],
                  streaming: false,
                };
              }
              return updated;
            });
          },
        },
      });

      clientRef.current = pcClient;

      // Connect to the WebSocket
      await pcClient.connect({ wsUrl });

    } catch (err) {
      console.error('Failed to connect:', err);
      setError(err.message || 'Failed to connect. Check microphone permissions.');
      setStatus('disconnected');
      await cleanup();
    }
  }, [cleanup]);

  // Disconnect
  const disconnect = useCallback(async () => {
    await cleanup();
    setStatus('disconnected');
  }, [cleanup]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    status,
    messages,
    error,
    connect,
    disconnect,
    isConnected: status !== 'disconnected' && status !== 'connecting',
  };
}
