
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
    XMarkIcon, PaperAirplaneIcon, UsersIcon, 
    MicrophoneIcon, FaceSmileIcon, PaperClipIcon, 
    PlayIcon, PauseIcon, CameraIcon
} from './Icons';
import { ChatMessage, UserProfile, Language } from '../types';
import { TRANSLATIONS } from '../constants';
import RadioStudio from './RadioStudio';

interface ChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  currentUser: UserProfile;
  onUpdateCurrentUser: (user: UserProfile) => void;
}

const EMOJIS = [
    '😊', '😂', '❤️', '🔥', '✨', '👍', '🎵', '📻', '🎧', '😎', 
    '🤩', '😮', '🥺', '😭', '🤯', '🙏', '💯', '🚀', '⭐', '🌈',
    '🍕', '🍺', '💃', '🕺', '🎉', '🎁', '👋', '💋', '😈', '🔞',
    '🥵', '🥶', '🤔', '👀', '🤫', '🤝', '💪', '🦁', '🛸', '💎'
];

const isEmojiOnly = (text: string) => {
  if (!text) return false;
  const nonEmojiRegex = /[a-zA-Z0-9\u0400-\u04FF]/; 
  const isPure = !nonEmojiRegex.test(text);
  const charCount = [...text.trim()].length;
  return isPure && charCount > 0 && charCount <= 3;
};

const ChatPanel: React.FC<ChatPanelProps> = ({ 
    isOpen, onClose, language, 
    currentUser, onUpdateCurrentUser
}) => {
  const t = TRANSLATIONS[language];
  const [activeMode, setActiveMode] = useState<'global' | 'ai'>('global');
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'sys1', senderId: 'system', text: '🌍 Глобальный чат StreamFlow активен!', timestamp: new Date(Date.now() - 3600000), read: true },
    { id: 'sys2', senderId: 'system', text: 'Пользователь @Neo joined the stream.', timestamp: new Date(Date.now() - 1800000), read: true }
  ]);

  const [inputText, setInputText] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [listenersCount, setListenersCount] = useState(1245);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const recordingIntervalRef = useRef<number | null>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (isOpen) setTimeout(scrollToBottom, 100);
  }, [messages, isOpen, scrollToBottom, activeMode]);

  useEffect(() => {
    const interval = setInterval(() => {
      setListenersCount(p => p + (Math.random() > 0.5 ? 1 : -1));
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const startRecording = async (e: React.PointerEvent) => {
    e.preventDefault();
    if (isRecording) return;
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunksRef.current = [];
        const mediaRecorder = new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;
        mediaRecorder.ondataavailable = (event) => audioChunksRef.current.push(event.data);
        mediaRecorder.onstop = () => {
            const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType });
            const reader = new FileReader();
            reader.readAsDataURL(audioBlob);
            reader.onloadend = () => sendMessage(undefined, undefined, reader.result as string);
            stream.getTracks().forEach(track => track.stop());
        };
        mediaRecorder.start();
        setIsRecording(true);
        recordingIntervalRef.current = window.setInterval(() => setRecordingTime(p => p + 1), 1000);
    } catch (err) {}
  };

  const stopRecording = (e: React.PointerEvent) => {
    e.preventDefault();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
        setIsRecording(false);
        if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
        setRecordingTime(0);
    }
  };

  const playVoiceMessage = (msgId: string, audioBase64: string) => {
    if (playingAudioId === msgId) {
        currentAudioRef.current?.pause();
        setPlayingAudioId(null);
        return;
    }
    const audio = new Audio(audioBase64);
    currentAudioRef.current = audio;
    setPlayingAudioId(msgId);
    audio.onended = () => setPlayingAudioId(null);
    audio.play();
  };

  const sendMessage = (text?: string, image?: string, audio?: string) => {
    if (!text && !image && !audio) return;
    const newMessage: ChatMessage = {
        id: Date.now().toString(),
        senderId: 'me',
        text, image, audioBase64: audio,
        timestamp: new Date(),
        read: true,
        isUserMessage: true
    };
    setMessages(prev => [...prev, newMessage]);
    setInputText('');
    setShowEmojiPicker(false);
  };

  if (!isOpen) return null;

  return (
    <aside className="w-full md:w-[400px] lg:w-[450px] flex flex-col glass-panel border-l border-[var(--panel-border)] shadow-2xl animate-in slide-in-from-right duration-500 bg-[var(--panel-bg)] z-50">
        
        <header className="h-20 flex items-center px-6 border-b border-[var(--panel-border)] bg-black/10 gap-4">
            <div className="flex-1">
                <div className="flex bg-[var(--input-bg)] p-1 rounded-2xl border border-white/5 gap-1">
                    <button 
                        onClick={() => setActiveMode('global')}
                        className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase transition-all flex items-center justify-center gap-2 ${activeMode === 'global' ? 'bg-primary text-white shadow-lg' : 'text-slate-500'}`}
                    >
                        <UsersIcon className="w-3.5 h-3.5" /> Hub
                    </button>
                    <button 
                        onClick={() => setActiveMode('ai')}
                        className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase transition-all flex items-center justify-center gap-2 ${activeMode === 'ai' ? 'bg-secondary text-white shadow-lg shadow-secondary/20' : 'text-slate-500'}`}
                    >
                        <div className="w-2 h-2 rounded-full bg-current animate-pulse"></div> AI Studio
                    </button>
                </div>
            </div>
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-white transition-colors bg-white/5 rounded-xl border border-white/5"><XMarkIcon className="w-6 h-6" /></button>
        </header>

        {activeMode === 'ai' ? (
            <div className="flex-1 p-6 overflow-y-auto no-scrollbar bg-black/5">
                <RadioStudio onClose={() => setActiveMode('global')} language={language} />
            </div>
        ) : (
            <>
                <div className="flex-1 overflow-y-auto p-6 space-y-5 no-scrollbar bg-black/5">
                    {messages.map((msg) => (
                        <div key={msg.id} className={`flex ${msg.senderId === 'me' ? 'justify-end' : 'justify-start'}`}>
                            {msg.senderId === 'system' ? (
                                <div className="w-full flex justify-center my-1">
                                    <span className="px-4 py-1.5 rounded-full bg-black/30 text-[9px] font-black text-slate-500 uppercase tracking-[0.2em] border border-white/5">{msg.text}</span>
                                </div>
                            ) : (
                                <div className={`relative max-w-[85%] p-4 rounded-3xl shadow-xl border ${msg.senderId === 'me' ? 'bg-primary text-white border-primary/50 rounded-tr-none' : 'glass-card border-[var(--panel-border)] text-[var(--text-base)] rounded-tl-none'}`}>
                                    {msg.text && (
                                      <p className={`font-black leading-relaxed break-words transition-all duration-300 ${isEmojiOnly(msg.text) ? 'text-6xl py-3 drop-shadow-xl' : 'text-sm'}`}>
                                        {msg.text}
                                      </p>
                                    )}
                                    {msg.audioBase64 && (
                                        <div className="flex items-center gap-3 py-1 min-w-[180px]">
                                            <button 
                                                onClick={() => playVoiceMessage(msg.id, msg.audioBase64!)}
                                                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${msg.senderId === 'me' ? 'bg-white/20 text-white' : 'bg-primary/20 text-primary'}`}
                                            >
                                                {playingAudioId === msg.id ? <PauseIcon className="w-5 h-5" /> : <PlayIcon className="w-5 h-5" />}
                                            </button>
                                            <div className="flex-1 h-1 bg-white/20 rounded-full overflow-hidden">
                                                <div className={`h-full bg-current ${playingAudioId === msg.id ? 'animate-shimmer w-full' : 'w-1/3'}`}></div>
                                            </div>
                                        </div>
                                    )}
                                    <div className="flex justify-end mt-2 opacity-50">
                                        <span className="text-[8px] font-bold uppercase">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                    <div ref={messagesEndRef} />
                </div>

                <div className="p-4 bg-[var(--player-bar-bg)] border-t border-[var(--panel-border)] relative">
                    {isRecording && (
                        <div className="absolute top-0 left-0 right-0 -translate-y-full p-4 bg-red-600/95 backdrop-blur-xl flex items-center justify-between border-t border-red-400/20">
                           <span className="text-[10px] font-black text-white uppercase tracking-[0.2em]">RECORDING VOICE... {recordingTime}s</span>
                           <button onPointerUp={stopRecording} className="px-6 py-2 bg-white text-red-600 rounded-full text-[10px] font-black uppercase tracking-widest">SEND</button>
                        </div>
                    )}

                    <div className="flex items-center gap-3">
                        <div className="flex items-center bg-[var(--input-bg)] rounded-[2rem] px-1 border border-[var(--input-border)] flex-1">
                            <textarea 
                                value={inputText}
                                onChange={e => setInputText(e.target.value)}
                                placeholder="Message to Hub..."
                                rows={1}
                                className="flex-1 bg-transparent border-none outline-none py-4 px-5 text-sm font-bold text-white resize-none"
                                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(inputText); } }}
                            />
                        </div>

                        {inputText.trim() ? (
                            <button onClick={() => sendMessage(inputText)} className="w-14 h-14 bg-primary text-white rounded-2xl flex items-center justify-center shadow-lg shadow-primary/20"><PaperAirplaneIcon className="w-7 h-7" /></button>
                        ) : (
                            <button 
                                onPointerDown={startRecording} 
                                onPointerUp={stopRecording}
                                className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg transition-all ${isRecording ? 'bg-red-500 scale-110' : 'bg-secondary'}`}
                            >
                                <MicrophoneIcon className="w-7 h-7 text-white" />
                            </button>
                        )}
                    </div>
                </div>
            </>
        )}
    </aside>
  );
};

export default ChatPanel;
