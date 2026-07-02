import React, { useState, useEffect } from "react";
import { Terminal, Shield, Sparkles, AlertTriangle, Cpu, HardDrive, Download, HelpCircle, FileCode, Monitor, Laptop, RefreshCw } from "lucide-react";
import OrbSimulator from "./components/OrbSimulator";
import TerminalLog from "./components/TerminalLog";
import FileBrowser from "./components/FileBrowser";
import DesktopClientInfo from "./components/DesktopClientInfo";
import { OrbState, Message, WorkspaceFile, SystemStats } from "./types";

export default function App() {
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [messages, setMessages] = useState<Message[]>([]);
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [systemStats, setSystemStats] = useState<SystemStats | null>(null);
  const [activeTab, setActiveTab] = useState<"terminal" | "files" | "setup">("terminal");
  
  // App-level immersive visual overlay states
  const [screenLocked, setScreenLocked] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flashScreen, setFlashScreen] = useState(false);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [volumeOverlay, setVolumeOverlay] = useState<{ visible: boolean; level: string }>({ visible: false, level: "" });
  const [toastNotification, setToastNotification] = useState<{ title: string; message: string } | null>(null);

  const [pyCode, setPyCode] = useState<string>("");
  const [reqCode, setReqCode] = useState<string>("");

  // Fetch initial files, system info, and client files on mount
  useEffect(() => {
    fetchWorkspaceFiles();
    fetchSystemStats();
    loadClientFiles();
  }, []);

  const loadClientFiles = async () => {
    try {
      const py = await handleReadFile("jarius.py");
      const req = await handleReadFile("requirements.txt");
      setPyCode(py);
      setReqCode(req);
    } catch (e) {
      console.error("Failed to load client scripts on load:", e);
    }
  };

  const fetchWorkspaceFiles = async () => {
    setFilesLoading(true);
    try {
      const res = await fetch("/api/files");
      if (res.ok) {
        const data = await res.json();
        setFiles(data.items);
      }
    } catch (e) {
      console.error("Failed to list files:", e);
    } finally {
      setFilesLoading(false);
    }
  };

  const fetchSystemStats = async () => {
    try {
      const res = await fetch("/api/system-info");
      if (res.ok) {
        const data = await res.json();
        setSystemStats(data);
      }
    } catch (e) {
      console.error("Failed to fetch system stats:", e);
    }
  };

  const handleReadFile = async (filename: string): Promise<string> => {
    try {
      const res = await fetch("/api/files/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filepath: filename }),
      });
      if (res.ok) {
        const data = await res.json();
        return data.content;
      }
      throw new Error("Failed to read");
    } catch (e) {
      console.error(e);
      return "# Error reading file from sandbox.";
    }
  };

  const handleWriteFile = async (filename: string, content: string): Promise<void> => {
    try {
      const res = await fetch("/api/files/write", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filepath: filename, content }),
      });
      if (!res.ok) throw new Error("Failed to write");
      
      // If client files were edited, update local cache copies too
      if (filename === "jarius.py") setPyCode(content);
      if (filename === "requirements.txt") setReqCode(content);

      // Refresh file tree
      fetchWorkspaceFiles();
    } catch (e) {
      console.error(e);
      throw e;
    }
  };

  // Chat/Command Processing Pipeline
  const handleSendCommand = async (text: string) => {
    if (!text.trim()) return;

    setOrbState("processing");
    const userMsgId = Math.random().toString();
    const userMsg: Message = {
      id: userMsgId,
      role: "user",
      content: text,
      timestamp: new Date().toLocaleTimeString(),
    };

    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!res.ok) {
        throw new Error("Server responded with error");
      }

      const data = await res.json();
      const replyText = data.reply;

      // Create assistant message
      const assistantMsgId = Math.random().toString();
      const assistantMsg: Message = {
        id: assistantMsgId,
        role: "assistant",
        content: replyText,
        timestamp: new Date().toLocaleTimeString(),
      };

      // Detect if Jarius returned an action block
      if (replyText.trim().startsWith("{") && replyText.trim().endsWith("}")) {
        try {
          const actionData = JSON.parse(replyText.trim());
          assistantMsg.isAction = true;
          assistantMsg.actionDetails = {
            action: actionData.action,
            args: actionData.args,
            status: "pending",
          };

          // Append immediately
          setMessages((prev) => [...prev, assistantMsg]);

          // Trigger simulated actions and overlays
          await executeActionSimulation(assistantMsgId, actionData.action, actionData.args);
        } catch (e) {
          // Speak normally if it failed JSON parsing
          setMessages((prev) => [...prev, assistantMsg]);
          setOrbState("speaking");
        }
      } else {
        // Normal text response
        setMessages((prev) => [...prev, assistantMsg]);
        setOrbState("speaking");
      }
    } catch (error: any) {
      console.error("Chat Error:", error);
      const errorMsg: Message = {
        id: Math.random().toString(),
        role: "assistant",
        content: `Error invoking Jarius cognitive systems. Verify your GEMINI_API_KEY inside the Secrets panel. Details: ${error.message}`,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages((prev) => [...prev, errorMsg]);
      setOrbState("speaking");
    }
  };

  // Simulates system actions inside the sandbox container beautifully
  const executeActionSimulation = async (msgId: string, action: string, args: any) => {
    // Helper to update specific message status
    const updateStatus = (status: "success" | "error" | "requires_confirmation", result?: any) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                actionDetails: m.actionDetails
                  ? { ...m.actionDetails, status, result }
                  : undefined,
              }
            : m
        )
      );
    };

    // Check for risky terminal commands to trigger confirm prompt
    if (action === "run_shell") {
      const cmd = args.command || "";
      const isDangerous = ["rm", "del", "format", "shred", "wipe", "shutdown"].some((kw) => cmd.toLowerCase().includes(kw));
      if (isDangerous) {
        updateStatus("requires_confirmation");
        setOrbState("idle");
        return;
      }
    }

    // Processing transition
    await new Promise((r) => setTimeout(r, 1200));

    try {
      switch (action) {
        case "weather":
          const city = args.city || "Tokyo";
          const weatherRes = await fetch(`/api/weather?city=${encodeURIComponent(city)}`);
          if (weatherRes.ok) {
            const wttrData = await weatherRes.json();
            const current = wttrData.current_condition?.[0];
            const temp = current?.temp_C || "22";
            const desc = current?.weatherDesc?.[0]?.value || "Clear";
            const resultString = `Weather in ${city}: ${desc}, Temp: ${temp}°C, Humidity: ${current?.humidity}%, Wind: ${current?.windspeedKmph} km/h`;
            updateStatus("success", resultString);
          } else {
            updateStatus("error", "Failed to retrieve wttr.in status.");
          }
          break;

        case "system_info":
          const sysRes = await fetch("/api/system-info");
          if (sysRes.ok) {
            const data = await sysRes.json();
            updateStatus("success", data);
          } else {
            updateStatus("error", "Failed to query system stats.");
          }
          break;

        case "list_directory":
          const fileRes = await fetch("/api/files");
          if (fileRes.ok) {
            const data = await fileRes.json();
            updateStatus("success", data.items);
          } else {
            updateStatus("error", "Failed to traverse workspace.");
          }
          break;

        case "read_file":
          const pathRead = args.filepath;
          const content = await handleReadFile(pathRead);
          updateStatus("success", content);
          break;

        case "write_file":
          const pathWrite = args.filepath;
          const textWrite = args.content || "";
          await handleWriteFile(pathWrite, textWrite);
          updateStatus("success", `Successfully wrote ${textWrite.length} bytes to ${pathWrite}.`);
          break;

        case "volume_control":
          const volAction = String(args.action || "50");
          setVolumeOverlay({ visible: true, level: volAction });
          setTimeout(() => setVolumeOverlay({ visible: false, level: "" }), 3000);
          updateStatus("success", `Adjusted virtual volume overlay to ${volAction}`);
          break;

        case "screenshot":
          setFlashScreen(true);
          setTimeout(() => setFlashScreen(false), 300);
          // Set a cute dummy dashboard snapshot URL
          setScreenshotUrl("https://images.unsplash.com/photo-1542751371-adc38448a05e?q=80&w=640&auto=format&fit=crop");
          updateStatus("success", "Screenshot saved in root directory as 'screenshot.png'");
          break;

        case "lock_screen":
          setScreenLocked(true);
          updateStatus("success", "System locked securely.");
          break;

        case "system_control":
          const sysAction = args.action || "shutdown";
          setCountdown(5);
          const interval = setInterval(() => {
            setCountdown((prev) => {
              if (prev === null || prev <= 1) {
                clearInterval(interval);
                setCountdown(null);
                setToastNotification({
                  title: `System simulated: ${sysAction.toUpperCase()}`,
                  message: `Simulated a successful system ${sysAction} countdown complete.`,
                });
                return null;
              }
              return prev - 1;
            });
          }, 1000);
          updateStatus("success", `Initiated system countdown for ${sysAction}`);
          break;

        case "send_notification":
          setToastNotification({
            title: args.title || "Jarius Alert",
            message: args.message || "Message complete",
          });
          updateStatus("success", "Toast notification dispatched.");
          break;

        case "reminder":
          const delayStr = args.datetime_str || "+10s";
          let delayMs = 10000;
          if (delayStr.startsWith("+")) {
            const amt = parseInt(delayStr.substring(1));
            const unit = delayStr.substring(delayStr.length - 1);
            if (unit === "s") delayMs = amt * 1000;
            if (unit === "m") delayMs = amt * 60000;
          }
          setTimeout(() => {
            setToastNotification({
              title: "⏰ JARIUS REMINDER",
              message: args.text || "Timer alert triggered!",
            });
          }, delayMs);
          updateStatus("success", `Reminder set successfully. Spawning alert in ${delayMs / 1000}s`);
          break;

        case "tell_joke":
          const jokes = [
            "Why do programmers wear glasses? Because they can't C#.",
            "There are 10 types of people in the world: those who understand binary, and those who don't.",
            "How many programmers does it take to change a light bulb? None, that's a hardware problem."
          ];
          const randomJoke = jokes[Math.floor(Math.random() * jokes.length)];
          updateStatus("success", randomJoke);
          break;

        case "open_application":
          updateStatus("success", `Launches command for executable: '${args.name}'`);
          setToastNotification({
            title: "Application launched",
            message: `Dispatched system launch command for '${args.name}'`,
          });
          break;

        case "open_website":
          const site = args.url_or_query || "google.com";
          updateStatus("success", `Opened tab connection for: ${site}`);
          window.open(site.startsWith("http") ? site : `https://${site}`, "_blank");
          break;

        case "run_shell":
          updateStatus("success", `Executed custom sandbox command: '${args.command}'\nReturned code 0.\nOutput: [MOCK_VM_CONTAINER] SUCCESS.`);
          break;

        case "clear_context":
          setMessages([]);
          updateStatus("success", "Memory buffers flushed.");
          break;

        default:
          updateStatus("success", "Executed simulated function parameter successfully.");
          break;
      }
      setOrbState("speaking");
    } catch (e: any) {
      updateStatus("error", e.message || "Execution exception.");
      setOrbState("speaking");
    }
  };

  const handleConfirmDangerousAction = (msgId: string, confirmed: boolean) => {
    const targetMsg = messages.find((m) => m.id === msgId);
    if (!targetMsg || !targetMsg.actionDetails) return;

    if (confirmed) {
      // Execute simulated action
      executeActionSimulation(msgId, targetMsg.actionDetails.action, targetMsg.actionDetails.args);
    } else {
      // Cancel
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                actionDetails: m.actionDetails
                  ? { ...m.actionDetails, status: "error", result: "Verbal confirmation denied by host user." }
                  : undefined,
              }
            : m
        )
      );
      setOrbState("speaking");
    }
  };

  return (
    <div id="jarius-dashboard-app" className="min-h-screen bg-[#050505] text-[#e2e8f0] flex flex-col font-sans selection:bg-blue-500 selection:text-white relative overflow-x-hidden">
      
      {/* 1. LOCK SCREEN OVERLAY */}
      {screenLocked && (
        <div id="lockscreen-overlay" className="absolute inset-0 bg-black/95 backdrop-blur-xl z-50 flex flex-col items-center justify-center space-y-6">
          <div className="w-24 h-24 rounded-full border border-red-500/30 flex items-center justify-center bg-red-950/20 shadow-[0_0_50px_rgba(239,68,68,0.2)] animate-pulse">
            <Shield className="text-red-400" size={36} />
          </div>
          <div className="text-center space-y-2">
            <h2 className="text-xl font-bold font-display uppercase tracking-widest text-red-400">Jarius Locked</h2>
            <p className="text-xs text-slate-500 font-mono">Console active. Verbal lock bypass initialized.</p>
          </div>
          <button
            onClick={() => {
              setScreenLocked(false);
              setToastNotification({ title: "System Restored", message: "Unlocked Jarius console companion." });
            }}
            className="px-6 py-2.5 bg-red-500 hover:bg-red-400 text-slate-950 font-bold font-mono rounded-xl transition-all shadow-[0_4px_20px_rgba(239,68,68,0.3)] text-xs uppercase cursor-pointer"
            id="unlock-dashboard"
          >
            Authenticate / Unlock
          </button>
        </div>
      )}

      {/* 2. CAMERA FLASH SCREENSHOT TRIGGER */}
      {flashScreen && (
        <div className="absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-300 opacity-80" />
      )}

      {/* 3. SCREENSHOT PREVIEW MODAL */}
      {screenshotUrl && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0a0a0a] border border-[#1e293b] rounded-2xl p-5 max-w-lg w-full space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-blue-400 uppercase font-bold">Screenshot Saved</span>
              <button
                onClick={() => setScreenshotUrl(null)}
                className="text-xs text-slate-500 hover:text-slate-300 cursor-pointer"
              >
                Close
              </button>
            </div>
            <img src={screenshotUrl} alt="Snapshot Preview" className="w-full h-auto rounded-lg border border-[#1e293b]" />
            <p className="text-[10px] text-slate-500 text-center font-mono">Saved in container root as 'screenshot.png'</p>
          </div>
        </div>
      )}

      {/* 4. COUNTDOWN OVERLAY */}
      {countdown !== null && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-40 flex flex-col items-center justify-center space-y-4">
          <div className="text-8xl font-black font-display text-red-500 tracking-tighter animate-ping">
            {countdown}
          </div>
          <p className="text-sm font-mono text-slate-400 uppercase tracking-widest animate-pulse">
            Executing Simulated System Shutdown Countdown
          </p>
        </div>
      )}

      {/* 5. VOLUME OVERLAY */}
      {volumeOverlay.visible && (
        <div className="fixed top-6 right-6 bg-[#0a0a0a]/95 border border-[#1e293b] rounded-xl p-4 shadow-2xl z-40 w-56 flex flex-col gap-2 font-mono">
          <div className="flex justify-between text-xs text-blue-400">
            <span>VOLUME LEVEL</span>
            <span>{volumeOverlay.level}</span>
          </div>
          <div className="w-full bg-[#050505] h-2 rounded-full overflow-hidden">
            <div
              className="bg-blue-500 h-full transition-all duration-300"
              style={{ width: volumeOverlay.level.includes("%") || parseInt(volumeOverlay.level) ? (volumeOverlay.level.includes("%") ? volumeOverlay.level : `${volumeOverlay.level}%`) : "50%" }}
            />
          </div>
        </div>
      )}

      {/* 6. FLOATING TOAST NOTIFICATION */}
      {toastNotification && (
        <div className="fixed bottom-6 right-6 bg-[#0a0a0a]/95 border-l-4 border-l-blue-500 border border-[#1e293b] rounded-r-xl p-4 shadow-2xl z-40 max-w-sm flex flex-col gap-1 transition-all">
          <div className="flex justify-between items-start gap-4">
            <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">{toastNotification.title}</span>
            <button
              onClick={() => setToastNotification(null)}
              className="text-[10px] text-slate-500 hover:text-slate-300 cursor-pointer"
            >
              ×
            </button>
          </div>
          <p className="text-[11px] text-slate-400 leading-normal">{toastNotification.message}</p>
        </div>
      )}

      {/* TOP HEADER NAVIGATION BAR */}
      <nav className="border-b border-[#1e293b] bg-[#0a0a0a] px-6 py-4 sticky top-0 z-30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-950 to-slate-900 border border-blue-400/30 flex items-center justify-center shadow-[0_0_15px_rgba(59,130,246,0.15)]">
            <Laptop className="text-blue-400" size={18} />
          </div>
          <div>
            <h1 className="text-sm font-black font-display text-slate-100 uppercase tracking-wider">Jarius Companion Terminal</h1>
            <p className="text-[10px] font-mono text-slate-500 leading-none mt-1">Status: SECURE SANDBOX CONNECTION ESTABLISHED</p>
          </div>
        </div>

        {/* API Warning if GEMINI_API_KEY is not defined */}
        {!process.env.GEMINI_API_KEY && (
          <div className="flex items-center gap-2 bg-yellow-500/5 border border-yellow-500/10 px-3 py-1.5 rounded-lg text-yellow-500/80 text-[10px] font-mono">
            <AlertTriangle size={13} className="shrink-0" />
            <span>GEMINI_API_KEY env not configured. Access Secrets panel.</span>
          </div>
        )}

        <div className="flex gap-2 font-mono text-[10px]">
          <span className="bg-[#050505] text-slate-400 border border-[#1e293b] px-3 py-1.5 rounded-xl uppercase font-bold tracking-wider">
            PORT: 3000
          </span>
          <span className="bg-[#050505] text-slate-500 border border-[#1e293b] px-3 py-1.5 rounded-xl uppercase">
            Platform: Web Emulator
          </span>
        </div>
      </nav>

      {/* DASHBOARD GRID CONTAINER */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-12 gap-6 items-stretch">
        
        {/* LEFT COLUMN: Visual Orb & Hardware status */}
        <div className="col-span-12 lg:col-span-4 flex flex-col gap-6">
          
          {/* Visual Simulator */}
          <div className="flex-1 min-h-[420px]">
            <OrbSimulator
              orbState={orbState}
              setOrbState={setOrbState}
              onSendCommand={handleSendCommand}
              lastResponseText={messages.filter((m) => m.role === "assistant").slice(-1)[0]?.content || "Jarius online. Full access granted. What can I execute for you?"}
              lastCommandText={messages.filter((m) => m.role === "user").slice(-1)[0]?.content || ""}
            />
          </div>

          {/* Sandbox Server hardware metrics card */}
          <div className="bg-[#0a0a0a] border border-[#1e293b] rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 border-b border-[#1e293b]/50 pb-2.5">
              <Cpu className="text-blue-500 shrink-0" size={14} />
              <span className="text-[11px] font-bold tracking-wider uppercase font-display text-slate-400">Sandbox Environment</span>
            </div>

            {systemStats ? (
              <div className="grid grid-cols-2 gap-4 font-mono text-[10px] text-slate-400">
                <div className="space-y-1">
                  <span className="text-slate-600 block text-[9px] uppercase">OS Type</span>
                  <span className="text-slate-200 block truncate">{systemStats.platform} {systemStats.release}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-600 block text-[9px] uppercase">Memory Total</span>
                  <span className="text-slate-200 block truncate">{systemStats.ramTotal}</span>
                </div>
                <div className="col-span-2 space-y-1">
                  <span className="text-slate-600 block text-[9px] uppercase">Processor Type</span>
                  <span className="text-slate-200 block truncate">{systemStats.cpuModel}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-600 block text-[9px] uppercase">Core Allocation</span>
                  <span className="text-slate-200 block">{systemStats.cpuCount} Virtual threads</span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-600 block text-[9px] uppercase">Docker Uptime</span>
                  <span className="text-slate-200 block">{systemStats.uptime}</span>
                </div>
              </div>
            ) : (
              <div className="py-6 flex items-center justify-center text-slate-500 text-[10px] font-mono gap-1.5">
                <RefreshCw size={11} className="animate-spin text-blue-500" />
                <span>Syncing Docker stats...</span>
              </div>
            )}
          </div>

        </div>

        {/* RIGHT COLUMN: Tab switcher (Action logs, file editor, setup guide) */}
        <div className="col-span-12 lg:col-span-8 flex flex-col bg-[#0a0a0a]/20 border border-[#1e293b] rounded-2xl p-5 shadow-2xl relative min-h-[500px]">
          
          {/* TAB BAR NAVIGATION */}
          <div className="flex border-b border-[#1e293b] mb-6 gap-2 font-mono text-[11px] font-bold">
            <button
              onClick={() => setActiveTab("terminal")}
              className={`pb-3 px-4 border-b-2 transition-all duration-300 uppercase cursor-pointer ${
                activeTab === "terminal"
                  ? "border-blue-500 text-blue-400"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
            >
              📟 Terminal Action Logs
            </button>
            <button
              onClick={() => setActiveTab("files")}
              className={`pb-3 px-4 border-b-2 transition-all duration-300 uppercase cursor-pointer ${
                activeTab === "files"
                  ? "border-blue-500 text-blue-400"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
            >
              📁 Workspace Explorer
            </button>
            <button
              onClick={() => setActiveTab("setup")}
              className={`pb-3 px-4 border-b-2 transition-all duration-300 uppercase cursor-pointer ${
                activeTab === "setup"
                  ? "border-blue-500 text-blue-400"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
            >
              💻 Local Python Setup
            </button>
          </div>

          {/* TAB DISPLAY CHANGER */}
          <div className="flex-1 overflow-hidden h-full">
            {activeTab === "terminal" && (
              <TerminalLog messages={messages} onConfirmAction={handleConfirmDangerousAction} />
            )}
            
            {activeTab === "files" && (
              <FileBrowser
                files={files}
                isLoading={filesLoading}
                onReadFile={handleReadFile}
                onWriteFile={handleWriteFile}
              />
            )}
            
            {activeTab === "setup" && (
              <DesktopClientInfo pyCode={pyCode} reqCode={reqCode} />
            )}
          </div>

        </div>

      </main>

      {/* FOOTER */}
      <footer className="border-t border-[#1e293b]/30 bg-[#050505] py-6 text-center text-slate-600 text-[10px] font-mono leading-relaxed mt-10">
        <p>Jarius Desktop AI Assistant & Web Companion Emulator</p>
        <p className="mt-1 opacity-50">Powered by Google Gemini-3.5-Flash & Tkinter GUI Services. Sandbox secure.</p>
      </footer>

    </div>
  );
}
