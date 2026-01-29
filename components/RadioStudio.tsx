
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, Modality, LiveServerMessage } from '@google/genai';
import { ConnectionStatus, ChatMessage } from '../types';
import { decode, encode, decodeAudioData } from '../services/audioUtils';
import Waveform from './Waveform';

const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

interface RadioStudioProps {
  onClose: () => void;
  language: string;
}

const RadioStudio: React.FC<RadioStudioProps> = ({ onClose, language }) => {
  const [status, setStatus] = useState<ConnectionStatus>(ConnectionStatus.DISCONNECTED);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isMuted, setIsMuted] = useState(false);
  
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const streamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<any>(null);

  const currentInputTextRef = useRef('');
  const currentOutputTextRef = useRef('');

  const addMessage = useCallback((role: 'user' | 'ai', text: string) => {
    if (!text.trim()) return;
    setMessages(prev => [
      ...prev,
      { id: Date.now().toString(), senderId: role, role, text, timestamp: Date.now(), read: true }
    ]);
  }, []);

  const cleanup = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    sourcesRef.current.forEach(source => source.stop());
    sourcesRef.current.clear();
    if (inputAudioCtxRef.current) inputAudioCtxRef.current.close();
    if (outputAudioCtxRef.current) outputAudioCtxRef.current.close();
    inputAudioCtxRef.current = null;
    outputAudioCtxRef.current = null;
    setStatus(ConnectionStatus.DISCONNECTED);
  }, []);

  const connectToAI = async () => {
    try {
      setStatus(ConnectionStatus.CONNECTING);
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

      inputAudioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: INPUT_SAMPLE_RATE });
      outputAudioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: OUTPUT_SAMPLE_RATE });
      
      inputAnalyserRef.current = inputAudioCtxRef.current.createAnalyser();
      outputAnalyserRef.current = outputAudioCtxRef.current.createAnalyser();

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } },
          },
          systemInstruction: `Вы - ИИ-ведущий радио StreamFlow. Вы энергичны, любите музыку и общительны. Язык общения: ${language === 'ru' ? 'Русский' : 'English'}.`,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            setStatus(ConnectionStatus.CONNECTED);
            const source = inputAudioCtxRef.current!.createMediaStreamSource(stream);
            const scriptProcessor = inputAudioCtxRef.current!.createScriptProcessor(4096, 1, 1);
            source.connect(inputAnalyserRef.current!);
            scriptProcessor.onaudioprocess = (e) => {
              if (isMuted) return;
              const inputData = e.inputBuffer.getChannelData(0);
              const int16 = new Int16Array(inputData.length);
              for (let i = 0; i < inputData.length; i++) int16[i] = inputData[i] * 32768;
              const pcmData = { data: encode(new Uint8Array(int16.buffer)), mimeType: 'audio/pcm;rate=16000' };
              sessionPromise.then(s => s.sendRealtimeInput({ media: pcmData }));
            };
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputAudioCtxRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.inputTranscription) currentInputTextRef.current += message.serverContent.inputTranscription.text;
            if (message.serverContent?.outputTranscription) currentOutputTextRef.current += message.serverContent.outputTranscription.text;
            if (message.serverContent?.turnComplete) {
              addMessage('user', currentInputTextRef.current);
              addMessage('ai', currentOutputTextRef.current);
              currentInputTextRef.current = '';
              currentOutputTextRef.current = '';
            }
            const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio) {
              const outCtx = outputAudioCtxRef.current!;
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outCtx.currentTime);
              const audioBuffer = await decodeAudioData(decode(base64Audio), outCtx, OUTPUT_SAMPLE_RATE, 1);
              const source = outCtx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputAnalyserRef.current!);
              outputAnalyserRef.current!.connect(outCtx.destination);
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
              sourcesRef.current.add(source);
            }
          },
          onerror: () => setStatus(ConnectionStatus.ERROR),
          onclose: () => setStatus(ConnectionStatus.DISCONNECTED)
        }
      });
      sessionRef.current = await sessionPromise;
    } catch (err) {
      setStatus(ConnectionStatus.ERROR);
    }
  };

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { scrollRef.current?.scrollTo(0, scrollRef.current.scrollHeight); }, [messages]);

  return (
    <div className="flex flex-col h-full text-slate-300">
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center gap-3">
          <div className={`w-2.5 h-2.5 rounded-full ${status === ConnectionStatus.CONNECTED ? 'bg-red-500 animate-pulse' : 'bg-slate-700'}`} style={{ boxShadow: status === ConnectionStatus.CONNECTED ? '0 0 15px #ef4444' : 'none' }} />
          <span className="text-[10px] font-black tracking-widest uppercase mono text-slate-400">
            {status === ConnectionStatus.CONNECTED ? 'ON AIR' : status === ConnectionStatus.CONNECTING ? 'Tuning...' : 'Standby'}
          </span>
        </div>
      </div>

      <div className="space-y-3 mb-6">
        <div className="bg-black/40 rounded-2xl p-3 border border-white/5 h-16 flex items-center relative overflow-hidden">
          <div className="absolute top-2 left-3 text-[8px] font-black uppercase tracking-widest text-blue-500/50">Host Voice</div>
          <Waveform analyser={outputAnalyserRef.current} color="#bc6ff1" height={40} />
        </div>
        <div className="bg-black/40 rounded-2xl p-3 border border-white/5 h-16 flex items-center relative overflow-hidden">
          <div className="absolute top-2 left-3 text-[8px] font-black uppercase tracking-widest text-red-500/50">Your Voice</div>
          <Waveform analyser={inputAnalyserRef.current} color="#ff007c" height={40} />
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto mb-6 space-y-4 pr-2 no-scrollbar">
        {messages.length === 0 && (
          <div className="text-center py-10 opacity-30 italic text-xs">
            Нажмите "Go Live", чтобы начать разговор с ИИ-ведущим.
          </div>
        )}
        {messages.map(m => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] p-4 rounded-3xl text-xs font-bold leading-relaxed shadow-lg ${m.role === 'user' ? 'bg-primary text-white' : 'glass-card border-white/10 text-slate-200'}`}>
              <p>{m.text}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-3">
        <button 
          onClick={status === ConnectionStatus.CONNECTED ? cleanup : connectToAI}
          className={`flex-1 py-4 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] transition-all shadow-2xl ${
            status === ConnectionStatus.CONNECTED ? 'bg-slate-800 border border-slate-700 text-slate-400' : 'bg-primary hover:scale-[1.02] active:scale-95 text-white'
          }`}
        >
          {status === ConnectionStatus.CONNECTED ? 'Stop Session' : status === ConnectionStatus.CONNECTING ? 'Connecting...' : 'Go Live with AI'}
        </button>
        {status === ConnectionStatus.CONNECTED && (
          <button 
            onClick={() => setIsMuted(!isMuted)}
            className={`p-4 rounded-2xl border transition-all ${isMuted ? 'bg-red-500/20 border-red-500 text-red-500' : 'bg-slate-800 border-slate-700 text-slate-400'}`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/></svg>
          </button>
        )}
      </div>
    </div>
  );
};

export default RadioStudio;
