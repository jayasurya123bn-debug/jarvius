export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  isAction?: boolean;
  actionDetails?: {
    action: string;
    args: any;
    status?: "pending" | "success" | "error" | "requires_confirmation";
    result?: any;
  };
}

export type OrbState = "idle" | "listening" | "processing" | "speaking";

export interface WorkspaceFile {
  name: string;
  type: "FILE" | "DIR";
  size: string;
}

export interface SystemStats {
  platform: string;
  release: string;
  arch: string;
  hostname: string;
  cpuModel: string;
  cpuCount: number;
  ramTotal: string;
  ramUsed: string;
  uptime: string;
}
