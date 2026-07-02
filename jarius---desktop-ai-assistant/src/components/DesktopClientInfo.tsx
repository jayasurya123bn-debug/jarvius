import React, { useState } from "react";
import { Download, Terminal, Shield, Sparkles, Monitor, Info, Check, Copy } from "lucide-react";

interface DesktopClientInfoProps {
  pyCode: string;
  reqCode: string;
}

export default function DesktopClientInfo({ pyCode, reqCode }: DesktopClientInfoProps) {
  const [copiedFile, setCopiedFile] = useState<string | null>(null);

  const handleCopy = (filename: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedFile(filename);
    setTimeout(() => setCopiedFile(null), 2000);
  };

  const downloadFile = (filename: string, text: string) => {
    const element = document.createElement("a");
    const file = new Blob([text], { type: "text/plain" });
    element.href = URL.createObjectURL(file);
    element.download = filename;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const steps = [
    {
      num: "01",
      title: "Prepare Dependencies",
      desc: "Install all required Python libraries. PyAudio captures clapping spikes, and pyttsx3 handles offline speaking synthesizers.",
      cmd: "pip install -r requirements.txt",
    },
    {
      num: "02",
      title: "Set Gemini API Token",
      desc: "Export your API key inside your desktop system environment variables to load Jarius's core cognitive brain.",
      cmd: 'export GEMINI_API_KEY="AIzaSy..."  # macOS/Linux\nset GEMINI_API_KEY="AIzaSy..."     # Windows CMD',
    },
    {
      num: "03",
      title: "Optional: Local LLM fallback",
      desc: "Install Ollama and run a local llama3 model. Jarius automatically falls back offline if internet connection drops.",
      cmd: "ollama pull llama3",
    },
    {
      num: "04",
      title: "Launch Jarius",
      desc: "Run the main script. A sleek frameless neon circular orb will appear, always-on-top of all application windows.",
      cmd: "python jarius.py",
    },
  ];

  return (
    <div id="desktop-client-info" className="space-y-6 h-full overflow-y-auto pr-2">
      
      {/* Intro Header */}
      <div className="bg-[#0a0a0a] border border-[#1e293b] rounded-2xl p-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-48 h-48 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Monitor className="text-blue-500" size={18} />
              <h2 className="text-sm font-bold font-display text-slate-300 tracking-wider uppercase">Deploy Jarius Locally</h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
              Jarius is designed to operate on your local desktop. Bring Jarius home! You can run the exact companion python code on your own machine to gain real, full access, voice control, and seamless Gemini/Ollama cognitive fallback layers.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              onClick={() => downloadFile("jarius.py", pyCode)}
              className="text-xs bg-blue-500 hover:bg-blue-400 text-white font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 transition-all shadow-[0_4px_15px_rgba(59,130,246,0.3)] cursor-pointer"
              id="download-jarius-py"
            >
              <Download size={13} />
              <span>jarius.py</span>
            </button>
            <button
              onClick={() => downloadFile("requirements.txt", reqCode)}
              className="text-xs bg-[#050505] border border-[#1e293b] text-blue-400 hover:bg-blue-500/10 px-4 py-2 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
              id="download-requirements-txt"
            >
              <Download size={13} />
              <span>requirements.txt</span>
            </button>
          </div>
        </div>
      </div>

      {/* Cyberpunk Steps Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {steps.map((step) => (
          <div
            key={step.num}
            className="bg-[#0a0a0a] border border-[#1e293b] rounded-xl p-5 hover:border-slate-700 transition-all flex gap-4"
          >
            <div className="text-2xl font-black font-display text-blue-500/20 tracking-tight shrink-0">
              {step.num}
            </div>
            <div className="space-y-2 flex-1 min-w-0">
              <h3 className="text-xs font-bold text-slate-200 tracking-wider font-display uppercase">{step.title}</h3>
              <p className="text-[11px] text-slate-400 leading-normal">{step.desc}</p>
              <div className="relative bg-[#050505] rounded-lg p-2.5 border border-[#1e293b]/50">
                <pre className="font-mono text-[10px] text-blue-400 overflow-x-auto whitespace-pre">
                  {step.cmd}
                </pre>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Code Inspect/Copy Quick Section */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        
        {/* Requirements Box */}
        <div className="border border-[#1e293b] bg-[#0a0a0a] rounded-xl overflow-hidden flex flex-col h-72">
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#0a0a0a] border-b border-[#1e293b]">
            <span className="text-[10px] font-mono font-bold text-blue-400">requirements.txt</span>
            <button
              onClick={() => handleCopy("requirements.txt", reqCode)}
              className="text-[9px] font-mono flex items-center gap-1 text-slate-400 hover:text-white transition-all cursor-pointer"
            >
              {copiedFile === "requirements.txt" ? <Check size={10} /> : <Copy size={10} />}
              <span>{copiedFile === "requirements.txt" ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <pre className="flex-1 p-3 overflow-auto font-mono text-[10px] text-slate-400 bg-[#050505]/30 whitespace-pre">
            {reqCode}
          </pre>
        </div>

        {/* Python launcher Box */}
        <div className="border border-[#1e293b] bg-[#0a0a0a] rounded-xl overflow-hidden flex flex-col h-72">
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#0a0a0a] border-b border-[#1e293b]">
            <span className="text-[10px] font-mono font-bold text-blue-400">jarius.py (Main Script launcher)</span>
            <button
              onClick={() => handleCopy("jarius.py", pyCode)}
              className="text-[9px] font-mono flex items-center gap-1 text-slate-400 hover:text-white transition-all cursor-pointer"
            >
              {copiedFile === "jarius.py" ? <Check size={10} /> : <Copy size={10} />}
              <span>{copiedFile === "jarius.py" ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <pre className="flex-1 p-3 overflow-auto font-mono text-[10px] text-slate-400 bg-[#050505]/30 whitespace-pre scrollbar-thin">
            {pyCode.substring(0, 1500) + "\n\n# ... [Remainder of code - Click download button or View inside Workspace tab to read all] ..."}
          </pre>
        </div>

      </div>

      {/* Safety Notice block */}
      <div className="bg-red-950/20 border border-red-500/20 rounded-xl p-4 flex gap-3 text-xs text-red-300">
        <Shield size={16} className="text-red-400 shrink-0 mt-0.5 animate-pulse" />
        <div className="space-y-1">
          <h4 className="font-bold tracking-wide text-red-400 font-display">SYSTEM SECURITY NOTE & WARNING</h4>
          <p className="leading-relaxed text-[10px] text-red-300/80">
            Jarius requires full shell, file reading, file writing, process management, screenshot, and volume permissions to fully execute your instructions on your native desktop. Jarius is programmed with safe, strict verbal confirmations before dangerous commands. Always verify the code in `jarius.py` prior to launching locally.
          </p>
        </div>
      </div>

    </div>
  );
}
