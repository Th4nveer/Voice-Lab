import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './components/layout/MainLayout';
import STTPage from './pages/STTPage';
import TTSPage from './pages/TTSPage';
import PipelinePage from './pages/PipelinePage';
import ConversationPage from './pages/ConversationPage';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MainLayout />}>
          <Route index element={<Navigate to="/stt" replace />} />
          <Route path="stt" element={<STTPage />} />
          <Route path="tts" element={<TTSPage />} />
          <Route path="pipeline" element={<PipelinePage />} />
          <Route path="conversation" element={<ConversationPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;

