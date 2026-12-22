import React, { useEffect, useRef, useState } from 'react';
import { generateSpeech, sendMessage, transcribeAudio } from '../services/openai';

interface LiveModeProps {
  onBack: () => void;
}

const LiveMode: React.FC<LiveModeProps> = ({ onBack }) => {
  const [status, setStatus] = useState<'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'ERROR'>('DISCONNECTED');
  const [volume, setVolume] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedVoice, setSelectedVoice] = useState<'alloy' | 'echo'>('alloy');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const connectedRef = useRef(false);

  useEffect(() => () => disconnect(), []);

  const disconnect = () => {
    connectedRef.current = false;
    if (recorderRef.current?.state !== 'inactive') recorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    setStatus('DISCONNECTED');
  };

  const playResponse = async (text: string) => {
    const base64 = await generateSpeech(text, selectedVoice);
    if (!base64) return;
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const audio = new Audio(URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' })));
    await audio.play();
  };

  const startLiveSession = async (voice: 'alloy' | 'echo') => {
    setStatus('CONNECTING');
    setErrorMsg('');
    setSelectedVoice(voice);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      connectedRef.current = true;
      setStatus('CONNECTED');

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        if (!connectedRef.current) return;
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        chunksRef.current = [];
        try {
          const transcript = await transcribeAudio(audioBlob);
          if (transcript.trim()) {
            const { text } = await sendMessage([], transcript, false);
            if (text) await playResponse(text);
          }
        } catch (error: any) {
          setStatus('ERROR');
          setErrorMsg(error.message || 'Voice request failed.');
          connectedRef.current = false;
          return;
        }
        if (connectedRef.current) recorder.start(5000);
      };
      recorder.start(5000);
    } catch (error: any) {
      setStatus('ERROR');
      setErrorMsg(error.message || 'Microphone access required.');
    }
  };

  return (
    <div className="flex flex-col items-center justify-center h-full bg-ai-bg text-ai-text relative font-sans overflow-hidden">
      <button onClick={onBack} className="absolute top-6 left-6 px-5 py-2.5 glass-panel text-ai-subtext rounded-full hover:bg-white/10 hover:text-white transition-all z-20 text-sm">
        Back
      </button>

      {status === 'DISCONNECTED' && (
        <div className="flex flex-col items-center gap-8 w-full max-w-lg px-6">
          <h2 className="text-3xl font-bold text-white">Select Voice Profile</h2>
          <div className="grid grid-cols-2 gap-6 w-full">
            <button onClick={() => startLiveSession('alloy')} className="flex flex-col items-center gap-3 p-8 rounded-2xl bg-white/5 border border-white/10 hover:border-ai-accent/50">
              <span className="text-lg font-medium">Neutral</span><span className="text-xs text-ai-subtext">Alloy</span>
            </button>
            <button onClick={() => startLiveSession('echo')} className="flex flex-col items-center gap-3 p-8 rounded-2xl bg-white/5 border border-white/10 hover:border-ai-accent/50">
              <span className="text-lg font-medium">Warm</span><span className="text-xs text-ai-subtext">Echo</span>
            </button>
          </div>
        </div>
      )}

      {(status === 'CONNECTING' || status === 'CONNECTED') && (
        <div className="text-center">
          <div className="w-32 h-32 rounded-full border-2 border-ai-accent animate-pulse mx-auto mb-6" />
          <p className="text-ai-subtext">{status === 'CONNECTING' ? 'Connecting...' : 'Listening...'}</p>
          <button onClick={disconnect} className="mt-6 text-sm underline">Stop</button>
        </div>
      )}

      {status === 'ERROR' && (
        <div className="text-center space-y-4">
          <p className="text-red-400">{errorMsg}</p>
          <button onClick={() => setStatus('DISCONNECTED')} className="underline">Try Again</button>
        </div>
      )}
    </div>
  );
};

export default LiveMode;
