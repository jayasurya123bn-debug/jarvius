import React, { useState, useEffect } from "react";
import { Folder, FileCode, RefreshCw, Eye, Clipboard, Save, HelpCircle, FileText } from "lucide-react";
import { WorkspaceFile } from "../types";

interface FileBrowserProps {
  onRefreshTrigger?: () => void;
  files: WorkspaceFile[];
  isLoading: boolean;
  onReadFile: (filename: string) => Promise<string>;
  onWriteFile: (filename: string, content: string) => Promise<void>;
}

export default function FileBrowser({
  files,
  isLoading,
  onReadFile,
  onWriteFile,
}: FileBrowserProps) {
  const [selectedFile, setSelectedFile] = useState<string | null>("jarius.py");
  const [fileContent, setFileContent] = useState<string>("");
  const [isReading, setIsReading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [filterText, setFilterText] = useState("");

  // Auto-read default file (jarius.py) on mount
  useEffect(() => {
    if (selectedFile) {
      handleReadFile(selectedFile);
    }
  }, [selectedFile]);

  const handleReadFile = async (filename: string) => {
    setIsReading(true);
    try {
      const content = await onReadFile(filename);
      setFileContent(content);
    } catch (e) {
      console.error(e);
      setFileContent("# Error reading file content from workspace.");
    } finally {
      setIsReading(false);
    }
  };

  const handleSaveFile = async () => {
    if (!selectedFile) return;
    setIsSaving(true);
    try {
      await onWriteFile(selectedFile, fileContent);
      alert(`File '${selectedFile}' written successfully!`);
    } catch (e) {
      alert("Error saving file to workspace.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(fileContent);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const filteredFiles = files.filter(f => 
    f.name.toLowerCase().includes(filterText.toLowerCase())
  );

  return (
    <div id="file-browser-container" className="flex flex-col bg-[#0a0a0a] border border-[#1e293b] rounded-2xl h-full shadow-2xl overflow-hidden relative">
      
      {/* Top Header Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 border-b border-[#1e293b] bg-[#0a0a0a]">
        
        {/* Left header */}
        <div className="px-4 py-3 border-b md:border-b-0 md:border-r border-[#1e293b] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Folder size={14} className="text-blue-500" />
            <span className="text-[11px] font-bold tracking-widest uppercase font-display text-slate-400">Workspace Files</span>
          </div>
          <span className="text-[9px] bg-[#050505] text-slate-400 border border-[#1e293b] px-2 py-0.5 rounded font-mono">
            {files.length} ITEMS
          </span>
        </div>

        {/* Right header (File content title) */}
        <div className="md:col-span-2 px-4 py-3 flex items-center justify-between bg-[#0a0a0a]">
          <div className="flex items-center gap-2">
            <FileCode size={14} className="text-blue-400" />
            <span className="text-[11px] font-mono text-slate-300 font-bold">
              {selectedFile ? selectedFile : "Select a file to inspect..."}
            </span>
          </div>

          {selectedFile && (
            <div className="flex items-center gap-2">
              <button
                onClick={handleCopy}
                className="text-[10px] flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#050505] border border-[#1e293b] text-blue-400 hover:bg-blue-500/5 transition-all font-mono cursor-pointer"
                title="Copy code to clipboard"
                id="copy-code-btn"
              >
                <Clipboard size={12} />
                <span>{copySuccess ? "Copied!" : "Copy Code"}</span>
              </button>
              
              <button
                onClick={handleSaveFile}
                disabled={isSaving}
                className="text-[10px] flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-500 hover:bg-blue-400 text-white font-bold transition-all font-mono cursor-pointer"
                id="save-code-btn"
              >
                <Save size={12} />
                <span>{isSaving ? "Saving..." : "Save Changes"}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Body Grid */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-3 overflow-hidden">
        
        {/* Left Side: Directory List */}
        <div className="border-b md:border-b-0 md:border-r border-[#1e293b] flex flex-col overflow-hidden bg-[#050505]/10">
          
          {/* File Filter Input */}
          <div className="p-3 border-b border-[#1e293b]/50">
            <input
              type="text"
              placeholder="Search files..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className="w-full bg-[#050505] border border-[#1e293b] focus:border-blue-500/50 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-200 placeholder-slate-600 outline-none"
            />
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {isLoading ? (
              <div className="flex items-center justify-center py-10 text-slate-500 gap-2 font-mono text-[11px]">
                <RefreshCw size={12} className="animate-spin text-blue-400" />
                <span>Scanning Workspace...</span>
              </div>
            ) : filteredFiles.length === 0 ? (
              <p className="text-center py-10 text-slate-600 text-[10px] font-mono">No matching files found.</p>
            ) : (
              filteredFiles.map((file) => (
                <button
                  key={file.name}
                  onClick={() => setSelectedFile(file.name)}
                  className={`w-full flex items-center justify-between p-2 rounded text-[11px] font-mono transition-all text-left group cursor-pointer
                    ${selectedFile === file.name 
                      ? "bg-blue-500/10 text-blue-300 border border-blue-500/20 shadow-[inset_0_0_10px_rgba(59,130,246,0.05)]" 
                      : "text-slate-400 hover:bg-slate-900 hover:text-slate-200 border border-transparent"
                    }
                  `}
                  id={`file-item-${file.name}`}
                >
                  <div className="flex items-center gap-2 truncate">
                    {file.type === "DIR" ? (
                      <Folder size={13} className="text-blue-500 shrink-0" />
                    ) : file.name.endsWith(".py") ? (
                      <FileCode size={13} className="text-amber-500 shrink-0" />
                    ) : (
                      <FileText size={13} className="text-slate-400 shrink-0" />
                    )}
                    <span className="truncate group-hover:underline">{file.name}</span>
                  </div>
                  <span className="text-[9px] text-slate-600 shrink-0 select-none group-hover:text-slate-500">
                    {file.size}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right Side: Code Viewer & Editor */}
        <div className="md:col-span-2 flex flex-col bg-[#050505] overflow-hidden">
          {selectedFile ? (
            <div className="flex-1 flex flex-col relative overflow-hidden">
              {isReading && (
                <div className="absolute inset-0 bg-[#050505]/90 backdrop-blur-xs flex items-center justify-center z-10 font-mono text-blue-400 text-xs gap-2">
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Streaming file contents...</span>
                </div>
              )}
              <textarea
                value={fileContent}
                onChange={(e) => setFileContent(e.target.value)}
                className="flex-1 p-4 font-mono text-xs bg-transparent text-slate-300 outline-none resize-none overflow-auto border-0 focus:ring-0 leading-relaxed"
                spellCheck="false"
                style={{ tabSize: 4 }}
                id="file-content-textarea"
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-600 p-8">
              <Eye size={30} className="opacity-15 mb-2 text-blue-400" />
              <p className="text-xs font-mono">Select a script from the workspace to read its code.</p>
              <p className="text-[10px] text-slate-700 mt-1 max-w-sm">
                Both the client files (<strong className="text-amber-500/80">jarius.py</strong> and <strong className="text-slate-400">requirements.txt</strong>) can be selected for single-click inspection!
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Warning Alert Banner */}
      <div className="px-4 py-2 bg-blue-500/5 border-t border-[#1e293b] flex items-start gap-2 text-[9px] text-slate-400 font-mono">
        <HelpCircle size={12} className="shrink-0 mt-0.5 text-blue-400" />
        <p className="leading-normal">
          <strong>SANDBOX SAFETY GUIDE:</strong> File writes directly modify your AI Studio container workspace folder. Save edits with care, ensuring correct Python syntax.
        </p>
      </div>

    </div>
  );
}
