import { useState, useEffect } from 'react';
import AudioRecorder from '../components/ui/AudioRecorder';
import { processSTT, processLLM, processTTS } from '../lib/api';
import { STT_MODELS, LLM_MODELS, TTS_MODELS, TTS_VOICES } from '../config/models';
import { Settings2, Loader2, Play, FileText, MessageSquare, Volume2 } from 'lucide-react';

const PipelinePage = () => {
  const [pipelineState, setPipelineState] = useState('idle'); // idle, stt, llm, tts, complete, error
  const [transcription, setTranscription] = useState('');
  const [llmResponse, setLlmResponse] = useState('');
  const [audioUrl, setAudioUrl] = useState(null);

  // Settings
  const [sttModel, setSttModel] = useState(STT_MODELS[0]?.id || 'whisper-1');
  const [llmModel, setLlmModel] = useState(LLM_MODELS[0]?.id || 'gpt-3.5-turbo');
  const [ttsModel, setTtsModel] = useState(TTS_MODELS[0]?.id || 'tts-1');

  const selectedProvider = TTS_MODELS.find(m => m.id === ttsModel)?.provider || 'openai';
  const availableVoices = TTS_VOICES[selectedProvider] || [];
  const [ttsVoice, setTtsVoice] = useState(availableVoices[0]?.id || 'alloy');

  useEffect(() => {
    if (availableVoices.length > 0 && !availableVoices.find(v => v.id === ttsVoice)) {
      setTtsVoice(availableVoices[0].id);
    }
  }, [selectedProvider]);

  const handleRecordingComplete = async (file) => {
    setPipelineState('stt');
    setTranscription('');
    setLlmResponse('');
    setAudioUrl(null);

    try {
      // 1. STT
      const text = await processSTT(file, sttModel);
      setTranscription(text);

      // 2. LLM
      setPipelineState('llm');
      const responseText = await processLLM(text, llmModel);
      setLlmResponse(responseText);

      // 3. TTS
      setPipelineState('tts');
      const audioBuffer = await processTTS(responseText, ttsVoice, ttsModel);
      const blob = new Blob([audioBuffer], { type: 'audio/mp3' });
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);

      setPipelineState('complete');
    } catch (error) {
      console.error(error);
      setPipelineState('error');
    }
  };

  const getStatusIcon = (step) => {
    if (pipelineState === step) return <Loader2 className="animate-spin" size={16} />;
    if (
      (step === 'stt' && (pipelineState === 'llm' || pipelineState === 'tts' || pipelineState === 'complete')) ||
      (step === 'llm' && (pipelineState === 'tts' || pipelineState === 'complete')) ||
      (step === 'tts' && pipelineState === 'complete')
    ) {
      return <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981' }} />;
    }
    return <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--border-color)' }} />;
  };

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
        <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }} className="gradient-text">Full Pipeline</h1>
        <p style={{ fontSize: '1.125rem' }}>Speech -&gt; LLM -&gt; Speech End-to-End Pipeline</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '2rem' }}>
        {/* Left Column: Settings & Input */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="card">
            <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Settings2 size={18} /> Settings
            </h3>

            <div style={{ marginBottom: '1rem' }}>
              <label>STT Model</label>
              <select className="input-field" value={sttModel} onChange={(e) => setSttModel(e.target.value)}>
                {STT_MODELS.map(m => (
                  <option key={m.id} value={m.id}>{m.name} ({m.provider})</option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label>LLM Model</label>
              <select className="input-field" value={llmModel} onChange={(e) => setLlmModel(e.target.value)}>
                {LLM_MODELS.map(m => (
                  <option key={m.id} value={m.id}>{m.name} ({m.provider})</option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label>TTS Model</label>
              <select className="input-field" value={ttsModel} onChange={(e) => setTtsModel(e.target.value)}>
                {TTS_MODELS.map(m => (
                  <option key={m.id} value={m.id}>{m.name} ({m.provider})</option>
                ))}
              </select>
            </div>

            <div>
              <label>TTS Voice</label>
              <select className="input-field" value={ttsVoice} onChange={(e) => setTtsVoice(e.target.value)}>
                {availableVoices.map(v => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>
          </div>

          <AudioRecorder onRecordingComplete={handleRecordingComplete} />
        </div>

        {/* Right Column: Output Stages */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

          {/* Stage 1: Transcription */}
          <div className="card" style={{ opacity: (pipelineState === 'idle' || pipelineState === 'error' && !transcription) ? 0.5 : 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div className="card-icon-wrapper" style={{ width: '32px', height: '32px', marginBottom: 0 }}>
                  <FileText size={16} />
                </div>
                <h4 style={{ margin: 0 }}>1. Transcription (STT)</h4>
              </div>
              {getStatusIcon('stt')}
            </div>
            <div style={{ backgroundColor: 'var(--bg-color)', padding: '1rem', borderRadius: 'var(--radius-md)', minHeight: '80px' }}>
              {transcription ? <p>{transcription}</p> : <p style={{ color: 'var(--text-muted)' }}>Waiting for audio input...</p>}
            </div>
          </div>

          {/* Stage 2: LLM Response */}
          <div className="card" style={{ opacity: (pipelineState === 'idle' || pipelineState === 'stt' || (pipelineState === 'error' && !llmResponse)) ? 0.5 : 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div className="card-icon-wrapper" style={{ width: '32px', height: '32px', marginBottom: 0 }}>
                  <MessageSquare size={16} />
                </div>
                <h4 style={{ margin: 0 }}>2. AI Response (LLM)</h4>
              </div>
              {getStatusIcon('llm')}
            </div>
            <div style={{ backgroundColor: 'var(--bg-color)', padding: '1rem', borderRadius: 'var(--radius-md)', minHeight: '120px' }}>
              {llmResponse ? <p>{llmResponse}</p> : <p style={{ color: 'var(--text-muted)' }}>Waiting for transcription...</p>}
            </div>
          </div>

          {/* Stage 3: Synthesized Speech */}
          <div className="card" style={{ opacity: pipelineState !== 'complete' ? 0.5 : 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div className="card-icon-wrapper" style={{ width: '32px', height: '32px', marginBottom: 0 }}>
                  <Volume2 size={16} />
                </div>
                <h4 style={{ margin: 0 }}>3. Generated Audio (TTS)</h4>
              </div>
              {getStatusIcon('tts')}
            </div>
            <div style={{ backgroundColor: 'var(--bg-color)', padding: '1rem', borderRadius: 'var(--radius-md)', minHeight: '80px', display: 'flex', alignItems: 'center' }}>
              {audioUrl ? (
                <audio controls src={audioUrl} autoPlay style={{ width: '100%' }} />
              ) : (
                <p style={{ color: 'var(--text-muted)' }}>Waiting for LLM response...</p>
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default PipelinePage;
