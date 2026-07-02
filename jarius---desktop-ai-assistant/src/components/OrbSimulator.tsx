import React, { useState, useEffect, useRef } from "react";
import { Mic, MicOff, Send, Volume2, VolumeX, RefreshCw, Terminal, CheckCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { OrbState, Message } from "../types";

interface OrbSimulatorProps {
  orbState: OrbState;
  setOrbState: (state: OrbState) => void;
  onSendCommand: (cmd: string) => Promise<void>;
  lastResponseText: string;
  lastCommandText: string;
}

export default function OrbSimulator({
  orbState,
  setOrbState,
  onSendCommand,
  lastResponseText,
  lastCommandText,
}: OrbSimulatorProps) {
  const [inputText, setInputText] = useState("");
  const [isMuted, setIsMuted] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [recognitionError, setRecognitionError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const synthRef = useRef<SpeechSynthesis | null>(null);
  const speechUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Initialize Speech Synthesis and Recognition
  useEffect(() => {
    if (typeof window !== "undefined") {
      synthRef.current = window.speechSynthesis;
      
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      
      if (SpeechRecognition) {
        const rec = new SpeechRecognition();
        rec.continuous = false;
        rec.interimResults = false;
        rec.lang = "en-US";

        rec.onstart = () => {
          setMicActive(true);
          setOrbState("listening");
          setRecognitionError(null);
        };

        rec.onresult = (event: any) => {
          const resultText = event.results[0][0].transcript;
          setInputText(resultText);
          handleSubmitVoice(resultText);
        };

        rec.onerror = (event: any) => {
          console.error("Speech Recognition Error:", event.error);
          setRecognitionError(`Mic error: ${event.error}`);
          setMicActive(false);
          setOrbState("idle");
        };

        rec.onend = () => {
          setMicActive(false);
        };

        recognitionRef.current = rec;
      } else {
        setRecognitionError("Speech recognition not supported in this browser.");
      }
    }

    return () => {
      if (synthRef.current) {
        synthRef.current.cancel();
      }
    };
  }, []);

  // Speak out voice response when Jarius speaks
  useEffect(() => {
    if (orbState === "speaking" && lastResponseText && !isMuted && synthRef.current) {
      synthRef.current.cancel(); // Stop current speech
      
      // Filter out JSON structures from being spoken
      let cleanText = lastResponseText;
      if (cleanText.trim().startsWith("{") && cleanText.trim().endsWith("}")) {
        try {
          const parsed = JSON.parse(cleanText);
          cleanText = `Executing system action ${parsed.action.replace(/_/g, ' ')}. Please monitor the terminal.`;
        } catch {
          cleanText = "Executing requested full-access function.";
        }
      }

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = 1.0;
      utterance.pitch = 0.95;
      
      // Select a nice voice if available
      const voices = synthRef.current.getVoices();
      const idealVoice = voices.find(v => v.name.toLowerCase().includes("google") || v.name.toLowerCase().includes("zira") || v.name.toLowerCase().includes("female"));
      if (idealVoice) {
        utterance.voice = idealVoice;
      }

      utterance.onend = () => {
        setOrbState("idle");
      };

      utterance.onerror = () => {
        setOrbState("idle");
      };

      speechUtteranceRef.current = utterance;
      synthRef.current.speak(utterance);
    }
  }, [orbState, lastResponseText, isMuted]);

  const toggleMic = () => {
    if (!recognitionRef.current) {
      alert("Speech recognition is not available in your current browser.");
      return;
    }

    if (micActive) {
      recognitionRef.current.stop();
    } else {
      if (synthRef.current) {
        synthRef.current.cancel(); // Mute assistant if speaking
      }
      setOrbState("listening");
      recognitionRef.current.start();
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    
    const text = inputText;
    setInputText("");
    onSendCommand(text);
  };

  const handleSubmitVoice = (voiceText: string) => {
    if (!voiceText.trim()) return;
    onSendCommand(voiceText);
  };

  const handleChipClick = (cmd: string) => {
    setInputText("");
    onSendCommand(cmd);
  };

  return (
    <div id="orb-simulator-container" className="flex flex-col items-center bg-[#0a0a0a] border border-[#1e293b] rounded-2xl p-6 h-full shadow-[0_0_50px_rgba(59,130,246,0.03)] relative overflow-hidden">
      
      {/* Background elegant blue glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-72 h-72 rounded-full bg-blue-500/5 blur-[100px] pointer-events-none" />

      {/* Title */}
      <div className="w-full flex items-center justify-between mb-8 z-10">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_#3b82f6]" />
          <h2 className="text-xs font-bold tracking-widest font-display text-slate-400 uppercase">Jarius Brain Frame</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsMuted(!isMuted)}
            className={`p-2 rounded-lg transition-colors border ${isMuted ? "border-red-500/20 text-red-400 hover:bg-red-500/5" : "border-[#1e293b] text-blue-400 hover:bg-blue-500/5"}`}
            title={isMuted ? "Unmute Jarius voice output" : "Mute Jarius voice output"}
            id="mute-button"
          >
            {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
        </div>
      </div>

      {/* ORB ACTIVE AREA */}
      <div className="flex-1 flex flex-col items-center justify-center relative w-full py-6">
        
        {/* Floating Bubble Tooltips near Orb */}
        <AnimatePresence>
          {lastCommandText && (
            <motion.div
              initial={{ opacity: 0, y: 15, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="absolute top-2 bg-[#0a0a0a] border border-[#1e293b] text-slate-300 text-xs px-3 py-1.5 rounded-full max-w-[220px] text-center shadow-[0_4px_20px_rgba(0,0,0,0.5)] z-20 font-sans"
              id="user-command-bubble"
            >
              <span className="text-blue-400 mr-1">You:</span>
              {lastCommandText.length > 50 ? `${lastCommandText.substring(0, 47)}...` : lastCommandText}
            </motion.div>
          )}
        </AnimatePresence>

        {/* The Animated Glassmorphic Orb */}
        <div className="relative cursor-pointer select-none group my-8" onClick={toggleMic} id="jarius-orb-sphere">
          
          {/* Outer dashed spinning ring */}
          <div className="absolute -inset-6 rounded-full border border-dashed border-blue-500/30 animate-spin pointer-events-none" style={{ animationDuration: "12s" }} />

          {/* Pulsing Orb Shadow */}
          <div className={`absolute -inset-4 rounded-full transition-all duration-1000 blur-2xl opacity-50 pointer-events-none
            ${orbState === "idle" ? "bg-blue-500/10 group-hover:bg-blue-500/20" : ""}
            ${orbState === "listening" ? "bg-blue-400/30 animate-pulse" : ""}
            ${orbState === "processing" ? "bg-amber-400/20 animate-pulse" : ""}
            ${orbState === "speaking" ? "bg-emerald-400/30" : ""}
          `} />

          {/* Core Sphere */}
          <div className="relative w-36 h-36 rounded-full border-2 border-blue-400 bg-gradient-to-br from-[#0f172a] to-[#020617] flex items-center justify-center shadow-[0_0_20px_rgba(59,130,246,0.5)]">
            
            {/* Glassmorphic Reflection Overlay */}
            <div className="absolute top-1 left-4 right-4 h-10 bg-gradient-to-b from-white/10 to-transparent rounded-full filter blur-[1px] pointer-events-none" />

            {/* 1. IDLE STATE: Breathing core */}
            {orbState === "idle" && (
              <motion.div
                animate={{
                  scale: [0.95, 1.05, 0.95],
                  opacity: [0.7, 0.9, 0.7],
                }}
                transition={{
                  duration: 4,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="w-16 h-16 rounded-full border border-blue-300/40 flex items-center justify-center"
              >
                <div className="w-3 h-3 bg-blue-400 rounded-full shadow-[0_0_10px_#60a5fa]" />
              </motion.div>
            )}

            {/* 2. LISTENING STATE: Bright spinning ring */}
            {orbState === "listening" && (
              <div className="relative w-28 h-28 flex items-center justify-center">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
                  className="absolute inset-0 rounded-full border-2 border-dashed border-blue-400"
                />
                <motion.div
                  animate={{ rotate: -360 }}
                  transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
                  className="absolute inset-2 rounded-full border border-blue-500/20"
                />
                <div className="w-14 h-14 rounded-full bg-[#020617] border border-blue-400 flex items-center justify-center shadow-[0_0_25px_rgba(59,130,246,0.4)]">
                  <Mic className="text-blue-400 animate-pulse" size={20} />
                </div>
              </div>
            )}

            {/* 3. PROCESSING STATE: Atomic Orbits */}
            {orbState === "processing" && (
              <div className="relative w-28 h-28 flex items-center justify-center">
                {/* Orbit 1 */}
                <motion.div
                  animate={{ rotateX: [70, 70], rotateY: [0, 360], rotateZ: [0, 360] }}
                  transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                  className="absolute w-24 h-24 rounded-full border border-amber-400/60"
                  style={{ transformStyle: "preserve-3d" }}
                />
                {/* Orbit 2 */}
                <motion.div
                  animate={{ rotateX: [30, 30], rotateY: [0, 360], rotateZ: [120, 480] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                  className="absolute w-24 h-24 rounded-full border border-orange-400/60"
                  style={{ transformStyle: "preserve-3d" }}
                />
                {/* Core Particle */}
                <motion.div
                  animate={{ scale: [0.8, 1.2, 0.8] }}
                  transition={{ duration: 1, repeat: Infinity, ease: "easeInOut" }}
                  className="w-10 h-10 rounded-full bg-amber-500/30 border border-amber-400 flex items-center justify-center"
                >
                  <RefreshCw className="text-amber-400 animate-spin" size={14} />
                </motion.div>
              </div>
            )}

            {/* 4. SPEAKING STATE: Equalizer visualizer */}
            {orbState === "speaking" && (
              <div className="flex items-end justify-center gap-1.5 w-24 h-24 rounded-full bg-blue-950/20 p-4">
                {[20, 40, 50, 30, 15].map((initialHeight, i) => (
                  <motion.div
                    key={i}
                    animate={{
                      height: [15, initialHeight, 10, initialHeight + 10, 15],
                    }}
                    transition={{
                      duration: 0.8 + i * 0.1,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="w-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]"
                    style={{ height: "15px" }}
                  />
                ))}
              </div>
            )}

          </div>
        </div>

        {/* Spoken tooltips (Response text displayed below) */}
        <AnimatePresence>
          {lastResponseText && (
            <motion.div
              initial={{ opacity: 0, y: -15, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="absolute bottom-2 bg-[#0a0a0a] border border-[#1e293b] text-slate-300 text-xs px-4 py-2.5 rounded-xl max-w-[280px] text-center shadow-[0_8px_30px_rgba(0,0,0,0.6)] z-20 font-mono leading-relaxed"
              id="jarius-response-bubble"
            >
              <span className="text-blue-400 font-bold block mb-1">JARIUS:</span>
              {lastResponseText.trim().startsWith("{") && lastResponseText.trim().endsWith("}") ? (
                <div className="flex items-center gap-1.5 justify-center text-blue-400">
                  <Terminal size={12} />
                  <span>Executing Full Access JSON Command</span>
                </div>
              ) : (
                cleanVoiceText(lastResponseText)
              )}
            </motion.div>
          )}
        </AnimatePresence>

      </div>

      {/* ERROR MESSAGE LOG */}
      {recognitionError && (
        <p className="text-xs text-red-400 mb-2 font-mono text-center max-w-[250px] bg-red-500/5 px-2.5 py-1 rounded border border-red-500/10">
          {recognitionError}
        </p>
      )}

      {/* QUICK CHIP CONTROLS */}
      <div className="w-full grid grid-cols-2 gap-2 mb-4 z-10">
        <button
          onClick={() => handleChipClick("Tell me a funny joke.")}
          className="text-[10px] bg-[#050505] hover:bg-blue-500/5 border border-[#1e293b] text-slate-400 hover:text-white font-mono py-1.5 px-2 rounded-lg transition-all text-center truncate"
        >
          ⚡ Tell Joke
        </button>
        <button
          onClick={() => handleChipClick("Show me system info.")}
          className="text-[10px] bg-[#050505] hover:bg-blue-500/5 border border-[#1e293b] text-slate-400 hover:text-white font-mono py-1.5 px-2 rounded-lg transition-all text-center truncate"
        >
          🔧 System Info
        </button>
        <button
          onClick={() => handleChipClick("Get local weather for Tokyo.")}
          className="text-[10px] bg-[#050505] hover:bg-blue-500/5 border border-[#1e293b] text-slate-400 hover:text-white font-mono py-1.5 px-2 rounded-lg transition-all text-center truncate"
        >
          🌤️ Local Weather
        </button>
        <button
          onClick={() => handleChipClick("Write a new file named note.txt with content 'Executed from AI Web Companion!'")}
          className="text-[10px] bg-[#050505] hover:bg-blue-500/5 border border-[#1e293b] text-slate-400 hover:text-white font-mono py-1.5 px-2 rounded-lg transition-all text-center truncate"
        >
          📝 Write file
        </button>
      </div>

      {/* BOTTOM CONTROL INPUTS */}
      <form onSubmit={handleTextSubmit} className="w-full flex items-center gap-2 border border-[#1e293b] bg-[#050505] rounded-xl p-1.5 z-10">
        <button
          type="button"
          onClick={toggleMic}
          className={`p-2.5 rounded-lg transition-all ${
            micActive 
              ? "bg-red-500 text-white animate-pulse" 
              : "bg-slate-900 text-blue-400 hover:bg-blue-500/10 border border-[#1e293b]"
          }`}
          title={micActive ? "Stop voice microphone" : "Speak to Jarius"}
          id="mic-trigger"
        >
          {micActive ? <MicOff size={16} /> : <Mic size={16} />}
        </button>

        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={micActive ? "Listening to your voice..." : "Enter command or ask Jarius..."}
          disabled={micActive}
          className="flex-1 bg-transparent border-0 outline-none focus:ring-0 text-slate-200 text-xs font-sans placeholder-slate-600 p-1"
          id="cmd-text-input"
        />

        <button
          type="submit"
          className="p-2.5 rounded-lg bg-blue-500 text-white hover:bg-blue-400 hover:scale-105 active:scale-95 transition-all shadow-[0_0_15px_rgba(59,130,246,0.3)]"
          id="send-cmd-button"
        >
          <Send size={15} />
        </button>
      </form>

    </div>
  );
}

// Clean model text helper for speaking synthesis
function cleanVoiceText(text: string): string {
  // strip formatting
  return text.replace(/[\*\`\#]/g, "").substring(0, 160);
}
