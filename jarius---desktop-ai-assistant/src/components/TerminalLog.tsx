import React, { useEffect, useRef } from "react";
import { Terminal, Shield, Check, AlertTriangle, Cpu, HardDrive } from "lucide-react";
import { Message } from "../types";

interface TerminalLogProps {
  messages: Message[];
  onConfirmAction: (msgId: string, confirmed: boolean) => void;
}

export default function TerminalLog({ messages, onConfirmAction }: TerminalLogProps) {
  const terminalEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Extract simulated actions from the assistant's responses
  const actionsOnly = messages.filter(
    (m) => m.isAction || (m.role === "assistant" && m.content.trim().startsWith("{") && m.content.trim().endsWith("}"))
  );

  return (
    <div id="terminal-log-container" className="flex flex-col bg-[#0a0a0a] border border-[#1e293b] rounded-2xl h-full font-mono overflow-hidden shadow-2xl relative">
      
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#0a0a0a] border-b border-[#1e293b]">
        <div className="flex items-center gap-2 text-slate-400">
          <Terminal size={14} className="text-blue-500 animate-pulse" />
          <span className="text-[11px] font-bold tracking-wider font-mono">JARIUS EXECUTOR CONSOLE v1.0.4</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-green-500/80" />
        </div>
      </div>

      {/* Terminal Screen Contents */}
      <div className="flex-1 p-4 overflow-y-auto text-xs text-slate-300 space-y-4">
        
        {/* Connection Header */}
        <div className="text-[11px] text-slate-500 leading-relaxed border-b border-[#1e293b] pb-2">
          <span>LOG INITIALIZED AT: {new Date().toLocaleDateString()} {new Date().toLocaleTimeString()}</span>
          <br />
          <span>ESTABLISHING VIRTUAL MACHINE IPC SOCKET... CONNECTED.</span>
          <br />
          <span>STATUS: ALL cognitive systems online. Offline Ollama fallback warm.</span>
        </div>

        {actionsOnly.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-slate-600">
            <Terminal size={24} className="opacity-20 mb-2 text-blue-500" />
            <p className="text-[11px]">System Idle. Speak or type commands inside the Orb Simulator.</p>
            <p className="text-[10px] mt-1 text-slate-700">Actions like 'write note.txt' or 'system info' will print here.</p>
          </div>
        ) : (
          actionsOnly.map((msg, idx) => {
            let actionName = "UNKNOWN";
            let args: any = {};
            let status = "success";
            let parsedOk = false;

            try {
              if (msg.isAction && msg.actionDetails) {
                actionName = msg.actionDetails.action;
                args = msg.actionDetails.args;
                status = msg.actionDetails.status || "success";
                parsedOk = true;
              } else {
                // Try parsing the content raw
                const parsed = JSON.parse(msg.content.trim());
                actionName = parsed.action;
                args = parsed.args;
                status = "success"; // Default for raw parsed
                parsedOk = true;
              }
            } catch (e) {
              parsedOk = false;
            }

            if (!parsedOk) return null;

            return (
              <div
                key={msg.id || idx}
                className="p-3 rounded-lg border bg-[#050505] transition-all border-[#1e293b] hover:border-slate-700"
                id={`terminal-action-${actionName}`}
              >
                {/* Action Header */}
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-blue-500 font-bold">jarius@desktop:~$</span>
                    <span className="text-slate-300 font-bold underline">{actionName}()</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border
                    ${status === "success" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : ""}
                    ${status === "pending" ? "bg-blue-500/10 text-blue-400 border-blue-500/20 animate-pulse" : ""}
                    ${status === "error" ? "bg-red-500/10 text-red-400 border-red-500/20" : ""}
                    ${status === "requires_confirmation" ? "bg-amber-500/10 text-amber-400 border-amber-500/20" : ""}
                  `}>
                    {status}
                  </span>
                </div>

                {/* Input Arguments */}
                <div className="text-[11px] text-slate-400 pl-4 border-l border-slate-800 space-y-1 my-2">
                  <span className="text-slate-500 block text-[10px] uppercase">Arguments</span>
                  <pre className="overflow-x-auto p-1.5 bg-[#0a0a0a] rounded text-blue-300 border border-[#1e293b]/50">
                    {JSON.stringify(args, null, 2)}
                  </pre>
                </div>

                {/* User verbal confirmation flow */}
                {status === "requires_confirmation" && (
                  <div className="mt-3 p-2.5 bg-amber-500/5 border border-amber-500/20 rounded-md flex flex-col gap-2">
                    <div className="flex items-start gap-2">
                      <Shield className="text-amber-400 shrink-0" size={14} />
                      <p className="text-[10px] text-amber-300 leading-normal">
                        <strong>DANGEROUS SHELL INTERCEPTED:</strong> Jarius detected a potentially dangerous terminal execution command. Verbal or manual confirmation is required.
                      </p>
                    </div>
                    <div className="flex gap-2 justify-end mt-1">
                      <button
                        onClick={() => onConfirmAction(msg.id, false)}
                        className="px-2 py-1 bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-400 rounded text-[10px] transition-all"
                        id="cancel-confirm"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => onConfirmAction(msg.id, true)}
                        className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded text-[10px] transition-all shadow-[0_0_10px_rgba(245,158,11,0.2)]"
                        id="accept-confirm"
                      >
                        Confirm Execute
                      </button>
                    </div>
                  </div>
                )}

                {/* Simulated/Real Execution Output */}
                {status === "success" && (
                  <div className="mt-2 text-[11px] bg-[#0a0a0a] p-2.5 rounded border border-[#1e293b] text-slate-300 max-h-48 overflow-y-auto">
                    <span className="text-slate-500 block text-[10px] uppercase mb-1">Stdout Output</span>
                    <p className="whitespace-pre-wrap font-mono">
                      {msg.actionDetails?.result 
                        ? (typeof msg.actionDetails.result === 'object' 
                            ? JSON.stringify(msg.actionDetails.result, null, 2) 
                            : String(msg.actionDetails.result))
                        : "Execution successful. Code 0. Returned void."}
                    </p>
                  </div>
                )}

                {/* Simulated/Real Execution Error */}
                {status === "error" && (
                  <div className="mt-2 text-[11px] bg-red-950/20 p-2.5 border border-red-500/20 rounded text-red-300">
                    <span className="text-red-500 font-bold block text-[10px] uppercase mb-1">Execution stderr</span>
                    <p className="font-mono">
                      {msg.actionDetails?.result || "Runtime error: Access denied or syntax exception."}
                    </p>
                  </div>
                )}
              </div>
            );
          })
        )}

        <div ref={terminalEndRef} />
      </div>

      {/* Status Footer */}
      <div className="px-4 py-2 bg-[#0a0a0a] border-t border-[#1e293b] flex items-center justify-between text-[10px] text-slate-500 font-mono">
        <div className="flex items-center gap-1">
          <Shield size={10} className="text-slate-500" />
          <span>SAFE ACCESS GRANTED</span>
        </div>
        <span>SHELL: BASHEMulator v3.2</span>
      </div>

    </div>
  );
}
