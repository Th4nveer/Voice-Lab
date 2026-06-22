import { useState, useRef } from 'react';
import { Mic, Square, Play, Pause } from 'lucide-react';

const AudioRecorder = ({ onRecordingComplete }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(audioBlob);
        setAudioUrl(url);
        
        // Convert Blob to File for the API
        const file = new File([audioBlob], 'recording.webm', { type: 'audio/webm' });
        if (onRecordingComplete) {
          onRecordingComplete(file);
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
      setAudioUrl(null); // Clear previous
    } catch (err) {
      console.error("Error accessing microphone", err);
      alert("Error accessing microphone. Please check permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      // Stop all tracks to release mic
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
    }
  };

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center' }}>
      <div className="card-icon-wrapper" style={{ marginBottom: 0 }}>
        <Mic size={20} />
      </div>
      <h3 style={{ fontSize: '1.125rem' }}>Audio Input</h3>
      <p style={{ textAlign: 'center', fontSize: '0.875rem' }}>
        Record an audio clip to process.
      </p>

      <div style={{ display: 'flex', gap: '1rem' }}>
        {!isRecording ? (
          <button className="btn btn-primary" onClick={startRecording}>
            <Mic size={16} style={{ marginRight: '0.5rem' }} /> Start Recording
          </button>
        ) : (
          <button className="btn" style={{ backgroundColor: '#ef4444', color: 'white' }} onClick={stopRecording}>
            <Square size={16} style={{ marginRight: '0.5rem' }} /> Stop Recording
          </button>
        )}
      </div>

      {audioUrl && (
        <div style={{ width: '100%', marginTop: '1rem' }}>
          <audio controls src={audioUrl} style={{ width: '100%' }} />
        </div>
      )}
    </div>
  );
};

export default AudioRecorder;
