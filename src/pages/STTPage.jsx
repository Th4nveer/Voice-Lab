import { useState } from 'react';
import AudioRecorder from '../components/ui/AudioRecorder';
import { processSTT } from '../lib/api';
import { STT_MODELS } from '../config/models';
import { FileText, Loader2 } from 'lucide-react';

const STTPage = () => {
  const [transcription, setTranscription] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [model, setModel] = useState(STT_MODELS[0]?.id || 'whisper-1');

  const handleRecordingComplete = async (file) => {
    setIsProcessing(true);
    setTranscription('');
    try {
      const text = await processSTT(file, model);
      setTranscription(text);
    } catch (error) {
      console.error(error);
      setTranscription('Error transcribing audio. Check API key and console.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
        <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }} className="gradient-text">Speech to Text</h1>
        <p style={{ fontSize: '1.125rem' }}>Convert your voice into text using state-of-the-art models.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
        {/* Left Column: Input */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="card">
            <h3 style={{ marginBottom: '1rem' }}>Settings</h3>
            <label>Model</label>
            <select 
              className="input-field" 
              value={model} 
              onChange={(e) => setModel(e.target.value)}
            >
              {STT_MODELS.map(m => (
                <option key={m.id} value={m.id}>{m.name} ({m.provider})</option>
              ))}
            </select>
          </div>

          <AudioRecorder onRecordingComplete={handleRecordingComplete} />
        </div>

        {/* Right Column: Output */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
            <div className="card-icon-wrapper" style={{ width: '32px', height: '32px', marginBottom: 0 }}>
              <FileText size={16} />
            </div>
            <h3 style={{ margin: 0 }}>Transcription Result</h3>
          </div>
          
          <div style={{ 
            flex: 1, 
            backgroundColor: 'var(--bg-color)', 
            borderRadius: 'var(--radius-md)', 
            padding: '1rem',
            minHeight: '200px',
            border: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
          }}>
            {isProcessing ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, color: 'var(--primary)' }}>
                <Loader2 className="animate-spin" size={24} style={{ animation: 'spin 1s linear infinite' }} />
                <span style={{ marginLeft: '0.5rem' }}>Processing...</span>
                <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
              </div>
            ) : transcription ? (
              <p style={{ color: 'var(--text-primary)' }}>{transcription}</p>
            ) : (
              <p style={{ color: 'var(--text-muted)', textAlign: 'center', margin: 'auto' }}>
                Transcription will appear here...
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default STTPage;
