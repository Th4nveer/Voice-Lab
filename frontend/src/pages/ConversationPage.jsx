import { useState, useRef, useEffect } from 'react';
import { useConversation } from '../hooks/useConversation';
import { STT_MODELS, LLM_MODELS, TTS_MODELS, TTS_VOICES } from '../config/models';
import {
  PhoneCall,
  PhoneOff,
  Settings2,
  User,
  Bot,
  Loader2,
  Mic,
  Volume2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

const ConversationPage = () => {
  const { status, messages, error, connect, disconnect, isConnected } = useConversation();

  // Settings
  const [sttModel, setSttModel] = useState(STT_MODELS[0]?.id || 'whisper-1');
  const [llmModel, setLlmModel] = useState(LLM_MODELS[0]?.id || 'gpt-4o');
  const [ttsModel, setTtsModel] = useState(TTS_MODELS[0]?.id || 'tts-1');
  const selectedProvider = TTS_MODELS.find(m => m.id === ttsModel)?.provider || 'openai';
  const availableVoices = TTS_VOICES[selectedProvider] || [];
  
  const [ttsVoice, setTtsVoice] = useState(availableVoices[0]?.id || 'alloy');
  const [showSettings, setShowSettings] = useState(false);

  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (availableVoices.length > 0 && !availableVoices.find(v => v.id === ttsVoice)) {
      setTtsVoice(availableVoices[0].id);
    }
  }, [selectedProvider]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleConnect = () => {
    connect({ sttModel, llmModel, ttsModel, ttsVoice });
  };

  const getStatusConfig = () => {
    switch (status) {
      case 'connecting':
        return { label: 'Connecting...', icon: <Loader2 className="animate-spin" size={14} />, color: '#f59e0b' };
      case 'listening':
        return { label: 'Listening', icon: <Mic size={14} />, color: '#10b981' };
      case 'thinking':
        return { label: 'Thinking...', icon: <Sparkles size={14} />, color: '#8b5cf6' };
      case 'speaking':
        return { label: 'Speaking', icon: <Volume2 size={14} />, color: '#3b82f6' };
      default:
        return { label: 'Disconnected', icon: null, color: 'var(--text-muted)' };
    }
  };

  const statusConfig = getStatusConfig();

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', height: 'calc(100vh - 6rem)', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '1.5rem', flexShrink: 0 }}>
        <h1 style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }} className="gradient-text">
          Conversation
        </h1>
        <p style={{ fontSize: '1.125rem' }}>
          Real-time voice AI — just speak naturally
        </p>
      </div>

      {/* Status Bar */}
      <div className="conversation-status-bar" style={{ flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {/* Animated orb */}
          <div
            className={`conversation-orb ${status === 'listening' ? 'orb-listening' : ''} ${status === 'speaking' ? 'orb-speaking' : ''} ${status === 'thinking' ? 'orb-thinking' : ''}`}
            style={{ '--orb-color': statusConfig.color }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: statusConfig.color, fontWeight: 500, fontSize: '0.875rem' }}>
            {statusConfig.icon}
            <span>{statusConfig.label}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            className="btn"
            style={{ padding: '0.375rem 0.625rem', backgroundColor: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}
            onClick={() => setShowSettings(!showSettings)}
            title="Settings"
          >
            <Settings2 size={16} />
          </button>
          {!isConnected ? (
            <button className="btn btn-primary conversation-connect-btn" onClick={handleConnect} disabled={status === 'connecting'}>
              <PhoneCall size={16} style={{ marginRight: '0.5rem' }} />
              {status === 'connecting' ? 'Connecting...' : 'Start Conversation'}
            </button>
          ) : (
            <button className="btn conversation-disconnect-btn" onClick={disconnect}>
              <PhoneOff size={16} style={{ marginRight: '0.5rem' }} />
              End
            </button>
          )}
        </div>
      </div>

      {/* Settings Panel (collapsible) */}
      {showSettings && (
        <div className="card conversation-settings" style={{ flexShrink: 0, marginBottom: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '1rem' }}>
            <div>
              <label>STT Model</label>
              <select
                className="input-field"
                value={sttModel}
                onChange={(e) => setSttModel(e.target.value)}
                disabled={isConnected}
              >
                {STT_MODELS.map(m => (
                  <option key={m.id} value={m.id}>{m.name} ({m.provider})</option>
                ))}
              </select>
            </div>
            <div>
              <label>LLM Model</label>
              <select
                className="input-field"
                value={llmModel}
                onChange={(e) => setLlmModel(e.target.value)}
                disabled={isConnected}
              >
                {LLM_MODELS.map(m => (
                  <option key={m.id} value={m.id}>{m.name} ({m.provider})</option>
                ))}
              </select>
            </div>
            <div>
              <label>TTS Model</label>
              <select
                className="input-field"
                value={ttsModel}
                onChange={(e) => setTtsModel(e.target.value)}
                disabled={isConnected}
              >
                {TTS_MODELS.map(m => (
                  <option key={m.id} value={m.id}>{m.name} ({m.provider})</option>
                ))}
              </select>
            </div>
            <div>
              <label>Voice</label>
              <select
                className="input-field"
                value={ttsVoice}
                onChange={(e) => setTtsVoice(e.target.value)}
                disabled={isConnected}
              >
                {availableVoices.map(v => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>
          </div>
          {isConnected && (
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.75rem' }}>
              Settings can only be changed when disconnected.
            </p>
          )}
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="conversation-error" style={{ flexShrink: 0 }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Transcript Area */}
      <div className="conversation-transcript">
        {messages.length === 0 ? (
          <div className="conversation-empty">
            <div className="conversation-empty-icon">
              <Mic size={32} />
            </div>
            <h3 style={{ marginBottom: '0.5rem', fontSize: '1.125rem' }}>
              {isConnected ? 'Start speaking...' : 'Ready to chat'}
            </h3>
            <p style={{ fontSize: '0.875rem', maxWidth: '400px' }}>
              {isConnected
                ? 'The AI is listening. Just speak naturally and it will respond.'
                : 'Click "Start Conversation" to begin a real-time voice conversation with AI.'}
            </p>
          </div>
        ) : (
          <div className="conversation-messages">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`conversation-bubble ${msg.role === 'user' ? 'bubble-user' : 'bubble-assistant'}`}
              >
                <div className="bubble-avatar">
                  {msg.role === 'user' ? <User size={14} /> : <Bot size={14} />}
                </div>
                <div className="bubble-content">
                  <span className="bubble-role">{msg.role === 'user' ? 'You' : 'Assistant'}</span>
                  <p className="bubble-text">
                    {msg.text}
                    {msg.streaming && <span className="typing-cursor" />}
                  </p>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Footer hint */}
      {isConnected && (
        <div style={{ textAlign: 'center', padding: '0.75rem', flexShrink: 0 }}>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            💡 Speak to interrupt the AI at any time
          </p>
        </div>
      )}
    </div>
  );
};

export default ConversationPage;
