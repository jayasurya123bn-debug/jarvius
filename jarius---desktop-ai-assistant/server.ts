import express from "express";
import path from "path";
import fs from "fs";
import os from "os";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// Initialize Express
const app = express();
app.use(express.json());

// Initialize Gemini SDK with telemetry header
const geminiApiKey = process.env.GEMINI_API_KEY;
let aiClient: GoogleGenAI | null = null;

if (geminiApiKey) {
  aiClient = new GoogleGenAI({
    apiKey: geminiApiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
}

// System prompt for the web companion
const WEB_SYSTEM_PROMPT = `You are "Jarius", a highly capable, sleek, slightly futuristic, and extremely loyal desktop AI assistant.
Your iconic greeting is: "Jarius online. Full access granted. What can I execute for you?"

You are running in a web companion and simulator environment that has access to a sandboxed workspace.
You can execute system operations and file actions. When the user asks you to perform an action, you MUST invoke it by returning a single JSON block.

To trigger an action, you must return a single, valid JSON object strictly matching this format:
{
  "action": "function_name",
  "args": {
    "arg_1": "value_1"
  }
}

The available functions you can run in this simulator are:
1. run_shell(command: string) - Runs a shell command.
2. read_file(filepath: string) - Reads content of a workspace file.
3. write_file(filepath: string, content: string) - Writes content to a workspace file.
4. list_directory(path: string) - Lists files in the workspace.
5. open_application(name: string) - Simulates opening a desktop application (notepad, calculator, browser).
6. open_website(url_or_query: string) - Simulates opening a website in the browser.
7. volume_control(action: string) - Adjusts system volume (up, down, mute, unmute, or a percentage).
8. system_control(action: string) - System control (shutdown, restart, logoff).
9. screenshot() - Captures a simulation screenshot.
10. reminder(text: string, datetime_str: string) - Sets a reminder.
11. tell_joke() - Tells a funny technology/programming joke.
12. system_info() - Returns system hardware stats (CPU, RAM, platform).
13. search_web(query: string) - Searches the web.
14. download_file(url: string, save_path: string) - Downloads a file.
15. kill_process(name: string) - Terminates a mock or real process.
16. send_notification(title: string, message: string) - Displays a toast.
17. get_clipboard() - Reads clipboard.
18. set_clipboard(text: string) - Writes clipboard.
19. media_control(action: string) - Controls media (play_pause, next, prev).
20. weather(city: string) - Returns weather using wttr.in.
21. lock_screen() - Locks the interface.
22. clear_context() - Resets chat memory.

If the user request does not require any tool execution, do not return JSON. Instead, reply in plain, natural conversational text with your professional assistant persona.
Always output EITHER the JSON block OR natural conversational text. Never mix them.
`;

// Helper: safe relative path resolver to avoid directory traversal
const safeResolve = (userPath: string): string => {
  const root = process.cwd();
  const resolved = path.resolve(root, userPath);
  if (resolved.startsWith(root)) {
    return resolved;
  }
  return root; // Fallback to safe directory
};

// --- API ROUTES ---

// Health Check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// Weather Proxy (bypass CORS)
app.get("/api/weather", async (req, res) => {
  const city = req.query.city as string || "London";
  try {
    const fetchRes = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1`);
    if (fetchRes.ok) {
      const data = await fetchRes.json();
      res.json(data);
    } else {
      res.status(500).json({ error: "wttr.in API returned non-200" });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Real System Stats of the Server
app.get("/api/system-info", (req, res) => {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const cpus = os.cpus();
  const uptime = os.uptime();
  
  res.json({
    status: "success",
    platform: os.platform(),
    release: os.release(),
    arch: os.arch(),
    hostname: os.hostname(),
    cpuModel: cpus[0]?.model || "Unknown",
    cpuCount: cpus.length,
    ramTotal: `${Math.round(totalMem / (1024 * 1024))} MB`,
    ramUsed: `${Math.round((totalMem - freeMem) / (1024 * 1024))} MB`,
    uptime: `${Math.round(uptime / 60)} minutes`,
  });
});

// Workspace File Operations (Real workspace file viewing for Jarius simulator)
app.get("/api/files", (req, res) => {
  try {
    const root = process.cwd();
    const items = fs.readdirSync(root, { withFileTypes: true })
      .filter(item => !item.name.startsWith(".") && item.name !== "node_modules" && item.name !== "dist")
      .map(item => ({
        name: item.name,
        type: item.isDirectory() ? "DIR" : "FILE",
        size: item.isFile() ? `${fs.statSync(path.join(root, item.name)).size} bytes` : "-"
      }));
    res.json({ status: "success", directory: root, items });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/files/read", (req, res) => {
  const { filepath } = req.body;
  if (!filepath) return res.status(400).json({ error: "Missing filepath" });
  
  try {
    const resolved = safeResolve(filepath);
    if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      return res.status(404).json({ error: `File not found: ${filepath}` });
    }
    const content = fs.readFileSync(resolved, "utf-8");
    res.json({ status: "success", filepath: resolved, content });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/files/write", (req, res) => {
  const { filepath, content } = req.body;
  if (!filepath || content === undefined) return res.status(400).json({ error: "Missing parameters" });
  
  try {
    const resolved = safeResolve(filepath);
    fs.writeFileSync(resolved, content, "utf-8");
    res.json({ status: "success", filepath: resolved, bytes_written: content.length });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Live Jarius Chat using Server-Side Gemini API
app.post("/api/chat", async (req, res) => {
  const { message, history } = req.body;
  if (!message) return res.status(400).json({ error: "Missing message query" });

  if (!aiClient) {
    return res.status(503).json({
      error: "Gemini API Client is not initialized. Please configure your GEMINI_API_KEY in Settings > Secrets."
    });
  }

  try {
    // Format conversation history correctly for Gemini Node SDK
    // Node SDK expects contents: [{ role: 'user', parts: [{ text: '...' }] }]
    const contentsPayload: any[] = [];
    
    // Convert incoming web history
    if (history && Array.isArray(history)) {
      history.forEach((h: any) => {
        contentsPayload.push({
          role: h.role === "assistant" ? "model" : "user",
          parts: [{ text: h.content }]
        });
      });
    }

    // Append the new user message
    contentsPayload.push({
      role: "user",
      parts: [{ text: message }]
    });

    // Generate content using Gemini 3.5 Flash
    const response = await aiClient.models.generateContent({
      model: "gemini-3.5-flash",
      contents: contentsPayload,
      config: {
        systemInstruction: WEB_SYSTEM_PROMPT,
        temperature: 0.7,
      }
    });

    const replyText = response.text || "No response text generated.";
    res.json({ reply: replyText });
  } catch (error: any) {
    console.error("Gemini API Error in /api/chat:", error);
    res.status(500).json({ error: error.message || "An error occurred with Gemini." });
  }
});


// --- VITE SETUP ---
async function bootstrap() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Jarius Web Server] Running on http://localhost:${PORT}`);
  });
}

bootstrap();
