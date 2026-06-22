import { useState, useEffect } from 'react';
import { processTTS } from '../lib/api';
import { TTS_MODELS, TTS_VOICES } from '../config/models';
import { Volume2, Loader2, Play } from 'lucide-react';

const TTSPage = () => {
  const [text, setText] = useState('Hello! Welcome to Voice Lab. This is a text to speech demonstration.');
  const [isProcessing, setIsProcessing] = useState(false);
  
  const [model, setModel] = useState(TTS_MODELS[0]?.id || 'tts-1');
  
  const selectedProvider = TTS_MODELS.find(m => m.id === model)?.provider || 'openai';
  const availableVoices = TTS_VOICES[selectedProvider] || [];
  
  const [voice, setVoice] = useState(availableVoices[0]?.id || 'alloy');
  const [audioUrl, setAudioUrl] = useState(null);

  useEffect(() => {
    if (availableVoices.length > 0 && !availableVoices.find(v => v.id === voice)) {
      setVoice(availableVoices[0].id);
    }
  }, [selectedProvider]);

  const handleGenerate = async () => {
    if (!text.trim()) return;
    
    setIsProcessing(true);
    setAudioUrl(null);
    try {
      const apiKey = import.meta.env.VITE_BACKEND_API_KEY || '';
      const params = new URLSearchParams({
        text: text,
        voice: voice,
        model: model,
        api_key: apiKey
      });
      
      const url = `/api/tts_stream?${params.toString()}`;
      setAudioUrl(url);
    } catch (error) {
      console.error(error);
      alert('Error setting up audio stream.');
    } finally {
      // Small delay so the spinner shows briefly to indicate action
      setTimeout(() => setIsProcessing(false), 500);
    }
  };

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
        <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }} className="gradient-text">Text to Speech</h1>
        <p style={{ fontSize: '1.125rem' }}>Transform text into lifelike spoken audio using state-of-the-art models.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
        {/* Left Column: Input */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="card">
            <h3 style={{ marginBottom: '1rem' }}>Settings</h3>
            
            <div style={{ marginBottom: '1rem' }}>
              <label>Model</label>
              <select 
                className="input-field" 
                value={model} 
                onChange={(e) => setModel(e.target.value)}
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
                value={voice} 
                onChange={(e) => setVoice(e.target.value)}
              >
                {availableVoices.map(v => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Right Column: Output */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
            <div className="card-icon-wrapper" style={{ width: '32px', height: '32px', marginBottom: 0 }}>
              <Volume2 size={16} />
            </div>
            <h3 style={{ margin: 0 }}>Content</h3>
          </div>
          
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <textarea
              className="input-field"
              style={{ flex: 1, minHeight: '150px', resize: 'vertical' }}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Enter text to synthesize..."
            />
            
            <button 
              className="btn btn-primary" 
              onClick={handleGenerate}
              disabled={isProcessing || !text.trim()}
              style={{ width: '100%', padding: '0.75rem' }}
            >
              {isProcessing ? (
                <><Loader2 className="animate-spin" size={18} style={{ marginRight: '0.5rem' }} /> Generating...</>
              ) : (
                <><Play size={18} style={{ marginRight: '0.5rem' }} /> Generate Audio</>
              )}
            </button>

            {audioUrl && (
              <div style={{ marginTop: '1rem', padding: '1rem', backgroundColor: 'var(--bg-color)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <p style={{ fontSize: '0.875rem', fontWeight: 500, marginBottom: '0.5rem' }}>Result</p>
                <audio controls src={audioUrl} autoPlay style={{ width: '100%' }} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TTSPage;
