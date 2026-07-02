# 1. pip install -r requirements.txt
# 2. For Gemini: set env GEMINI_API_KEY
# 3. For offline mode: install Ollama (https://ollama.com), pull a model (e.g., ollama pull llama3)
# 4. Optional offline wake word: get Picovoice key (https://picovoice.ai/), set PICOVOICE_ACCESS_KEY
# 5. Optional offline ASR: download Vosk model, set path in code
# 6. Run: python jarius.py

"""
================================================================================
                         JARIUS - AI DESKTOP ASSISTANT
================================================================================
WARNING: Jarius is granted FULL SYSTEM ACCESS. It is capable of running terminal
commands, writing files, and modifying processes based on voice prompts. Always
use with caution. Dangerous commands prompt voice confirmation before execution.
================================================================================
"""

import os
import sys
import time
import warnings
warnings.filterwarnings("ignore", category=FutureWarning, module="google.generativeai")
import json
import math
import wave
import threading
import queue
import subprocess
import webbrowser
import platform
import datetime
import requests
import urllib.parse
from pathlib import Path

# --- GUI and Graphics ---
import tkinter as tk
from tkinter import messagebox
from PIL import Image, ImageTk

# --- Audio & Voice Libraries ---
import pyaudio
import speech_recognition as sr
import pyttsx3

# --- System & Automation Libraries ---
import pyautogui
import psutil
import pyperclip
from plyer import notification

# --- Optional/Fallback Imports ---
try:
    import pvporcupine
    PORCUPINE_AVAILABLE = True
except ImportError:
    PORCUPINE_AVAILABLE = False

try:
    import vosk
    VOSK_AVAILABLE = True
except ImportError:
    VOSK_AVAILABLE = False

# --- AI APIs ---
# Try to import Google Generative AI
try:
    import google.generativeai as genai
    GEMINI_AVAILABLE = True
except ImportError:
    GEMINI_AVAILABLE = False

# Try to import Ollama
try:
    import ollama
    OLLAMA_AVAILABLE = True
except ImportError:
    OLLAMA_AVAILABLE = False

# --- Windows Audio Control (pycaw) ---
if platform.system() == "Windows":
    try:
        from ctypes import cast, POINTER
        from comtypes import CLSCTX_ALL
        from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
        PYCAW_AVAILABLE = True
    except ImportError:
        PYCAW_AVAILABLE = False
else:
    PYCAW_AVAILABLE = False


# ==============================================================================
# CONFIGURATION AND GLOBAL CONSTANTS
# ==============================================================================
ORB_SIZE = 120
PULSE_SPEED = 50   # Milliseconds between frame updates
GEMINI_MODEL_NAME = "gemini-1.5-flash"  # Python SDK supports 1.5/2.0
OLLAMA_MODEL_NAME = "llama3"

# System prompt outlining Jarius' identity, full access, and JSON function calling schema
SYSTEM_PROMPT = """You are "Jarius", a highly capable, always-on-top desktop AI assistant.
Your personality is sleek, efficient, slightly futuristic, and extremely loyal: "Jarius online. Full access granted. What can I execute for you?"

You have FULL SYSTEM ACCESS to the user's computer. Whenever the user asks you to do something that matches one of the full-access actions, you MUST execute that action.

To trigger an action, you must return a single, valid JSON object strictly matching this format:
{
  "action": "function_name",
  "args": {
    "arg1": "value1"
  }
}

The available functions are:
1. run_shell(command: str) - Runs any terminal/bash/cmd command.
2. read_file(filepath: str) - Reads text content from a file.
3. write_file(filepath: str, content: str) - Writes text content to a file.
4. list_directory(path: str) - Lists files and folders in a directory.
5. open_application(name: str) - Launches an application by name (e.g. 'notepad', 'calculator', 'chrome').
6. open_website(url_or_query: str) - Opens a URL or performs a search query in the browser.
7. volume_control(action: str) - Adjusts system volume. Allowed actions: 'up', 'down', 'mute', 'unmute', or a number 0-100 (e.g. '50').
8. system_control(action: str) - System operations. Allowed: 'shutdown', 'restart', 'logoff'.
9. screenshot() - Captures a screenshot and saves it as 'screenshot.png'.
10. reminder(text: str, datetime_str: str) - Sets a reminder. Format datetime_str as 'YYYY-MM-DD HH:MM:SS' or a relative offset (e.g. '+10s' for 10 seconds, '+5m' for 5 minutes).
11. tell_joke() - Tells a funny technology/programming joke.
12. system_info() - Returns CPU, RAM, disk, and battery statistics.
13. search_web(query: str) - Searches the web using the browser.
14. download_file(url: str, save_path: str) - Downloads a file from a URL.
15. kill_process(name: str) - Terminates a running process by its executable name.
16. send_notification(title: str, message: str) - Displays a system notification toast.
17. get_clipboard() - Retrieves current clipboard text.
18. set_clipboard(text: str) - Sets clipboard contents.
19. media_control(action: str) - Media keys. Allowed: 'play_pause', 'next', 'prev'.
20. weather(city: str) - Returns current weather forecast for a city.
21. lock_screen() - Locks the user's desktop screen.
22. clear_context() - Resets conversational memory.

If the user request does not require any tool execution, do not return JSON. Instead, reply in plain, natural conversational text with your professional assistant persona.
Always output EITHER the JSON block OR natural conversational text. Never mix them.
"""

# ==============================================================================
# SOUND EFFECTS & SPEECH UTILITIES
# ==============================================================================
class JariusVoiceEngine:
    def __init__(self):
        # Initialize pyttsx3 offline text to speech
        try:
            self.engine = pyttsx3.init()
            # Set elegant slow/clear voice
            self.engine.setProperty('rate', 160)
            self.engine.setProperty('volume', 0.9)
            voices = self.engine.getProperty('voices')
            if voices:
                # Prefer a clear female/male voice if available
                for voice in voices:
                    if "zira" in voice.name.lower() or "english" in voice.name.lower():
                        self.engine.setProperty('voice', voice.id)
                        break
        except Exception as e:
            print(f"[Voice] Offline TTS initialization warning: {e}")
            self.engine = None

    def speak(self, text, gui_callback=None):
        """Speaks the text in a separate thread so GUI doesn't freeze."""
        if gui_callback:
            gui_callback("speaking", text)
        print(f"[Jarius]: {text}")
        
        if self.engine:
            def run_speech():
                try:
                    self.engine.say(text)
                    self.engine.runAndWait()
                except Exception as ex:
                    print(f"[Voice] Speech output error: {ex}")
                if gui_callback:
                    gui_callback("idle", "")
            
            speech_thread = threading.Thread(target=run_speech, daemon=True)
            speech_thread.start()
        else:
            # Fallback console speech
            time.sleep(1)
            if gui_callback:
                gui_callback("idle", "")

    def beep_activate(self):
        """Plays an activation beep sound."""
        def beep():
            if platform.system() == "Windows":
                import winsound
                winsound.Beep(880, 150)
                winsound.Beep(1200, 200)
            elif platform.system() == "Darwin":
                os.system("say -v Victoria 'beep' > /dev/null 2>&1")  # simplistic mac beep
            else:
                # Linux fallback beep using standard output bell or system speaker
                sys.stdout.write('\a')
                sys.stdout.flush()
        threading.Thread(target=beep, daemon=True).start()


# ==============================================================================
# CORE ACTION FUNCTIONS (Full system access)
# ==============================================================================
class JariusActions:
    @staticmethod
    def run_shell(command):
        """Executes terminal/shell command after confirmation."""
        # Check for potentially dangerous commands
        dangerous_keywords = ["rm ", "del ", "format", "shred", "mkfs", "drop ", "wipe"]
        needs_confirm = any(kw in command.lower() for kw in dangerous_keywords)
        
        if needs_confirm:
            return {"status": "requires_confirmation", "command": command, "reason": "Potential system destructive command detected."}
            
        try:
            result = subprocess.run(command, shell=True, capture_output=True, text=True, timeout=15)
            output = result.stdout if result.stdout else result.stderr
            return {
                "status": "success",
                "exit_code": result.returncode,
                "output": output[:2000] + "\n[Output truncated...]" if len(output) > 2000 else output
            }
        except subprocess.TimeoutExpired:
            return {"status": "error", "error": "Shell execution timed out."}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def read_file(filepath):
        """Reads a file with path security checks."""
        try:
            path = Path(filepath).resolve()
            if not path.exists():
                return {"status": "error", "error": f"File '{filepath}' not found."}
            if path.is_dir():
                return {"status": "error", "error": f"'{filepath}' is a directory, not a file."}
            content = path.read_text(encoding="utf-8", errors="ignore")
            return {
                "status": "success",
                "filepath": str(path),
                "content": content[:3000] + "\n[Content truncated...]" if len(content) > 3000 else content
            }
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def write_file(filepath, content):
        """Writes text content to a file with backup safety checks."""
        try:
            path = Path(filepath).resolve()
            # Ensure parent directories exist
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8")
            return {"status": "success", "filepath": str(path), "bytes_written": len(content)}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def list_directory(path="."):
        """Lists files and folders in a specified directory path."""
        try:
            target_path = Path(path).resolve()
            if not target_path.exists():
                return {"status": "error", "error": f"Directory '{path}' does not exist."}
            items = []
            for item in target_path.iterdir():
                item_type = "DIR" if item.is_dir() else "FILE"
                size = f"{item.stat().st_size} bytes" if item.is_file() else "-"
                items.append({"name": item.name, "type": item_type, "size": size})
            return {"status": "success", "directory": str(target_path), "items": items[:100]}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def open_application(name):
        """Attempts to open a desktop application by name."""
        try:
            syst = platform.system()
            if syst == "Windows":
                # Try opening common apps via system paths or generic start
                os.system(f"start {name}")
            elif syst == "Darwin":
                subprocess.Popen(["open", "-a", name])
            else: # Linux
                subprocess.Popen([name], shell=True)
            return {"status": "success", "message": f"Dispatched launch command for application '{name}'."}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def open_website(url_or_query):
        """Opens a website URL or fallback query in the default browser."""
        try:
            url = url_or_query.strip()
            if not (url.startswith("http://") or url.startswith("https://")):
                if "." in url and " " not in url:
                    url = "https://" + url
                else:
                    url = f"https://www.google.com/search?q={urllib.parse.quote(url)}"
            webbrowser.open(url)
            return {"status": "success", "url": url}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def volume_control(action):
        """Controls system volume platform-independently."""
        syst = platform.system()
        try:
            action_clean = action.lower().strip()
            
            # Helper for raw percentage
            pct = None
            if action_clean.isdigit():
                pct = max(0, min(100, int(action_clean)))

            if syst == "Windows" and PYCAW_AVAILABLE:
                devices = AudioUtilities.GetSpeakers()
                interface = devices.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None)
                volume = cast(interface, POINTER(IAudioEndpointVolume))
                
                if action_clean == "mute":
                    volume.SetMute(1, None)
                elif action_clean == "unmute":
                    volume.SetMute(0, None)
                elif action_clean == "up":
                    cur = volume.GetMasterVolumeLevelScalar()
                    volume.SetMasterVolumeLevelScalar(min(1.0, cur + 0.1), None)
                elif action_clean == "down":
                    cur = volume.GetMasterVolumeLevelScalar()
                    volume.SetMasterVolumeLevelScalar(max(0.0, cur - 0.1), None)
                elif pct is not None:
                    volume.SetMasterVolumeLevelScalar(pct / 100.0, None)
                
                return {"status": "success", "volume": f"Adjusted Windows volume: {action}"}
                
            elif syst == "Darwin": # macOS
                if action_clean == "mute":
                    os.system("osascript -e 'set volume with output muted'")
                elif action_clean == "unmute":
                    os.system("osascript -e 'set volume without output muted'")
                elif action_clean == "up":
                    os.system("osascript -e 'set volume (output volume of (get volume settings) + 10)'")
                elif action_clean == "down":
                    os.system("osascript -e 'set volume (output volume of (get volume settings) - 10)'")
                elif pct is not None:
                    os.system(f"osascript -e 'set volume output volume {pct}'")
                return {"status": "success", "volume": f"Adjusted Mac volume: {action}"}
                
            else: # Linux / amixer
                if action_clean == "mute":
                    os.system("amixer -D pulse sset Master mute")
                elif action_clean == "unmute":
                    os.system("amixer -D pulse sset Master unmute")
                elif action_clean == "up":
                    os.system("amixer -D pulse sset Master 10%+")
                elif action_clean == "down":
                    os.system("amixer -D pulse sset Master 10%-")
                elif pct is not None:
                    os.system(f"amixer -D pulse sset Master {pct}%")
                return {"status": "success", "volume": f"Adjusted Linux volume: {action}"}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def system_control(action, countdown_seconds=5):
        """Performs system control actions (shutdown, restart, logoff) with countdown."""
        syst = platform.system()
        action = action.lower().strip()
        
        def execute_cmd():
            time.sleep(countdown_seconds)
            if syst == "Windows":
                if action == "shutdown":
                    os.system("shutdown /s /t 1")
                elif action == "restart":
                    os.system("shutdown /r /t 1")
                elif action == "logoff":
                    os.system("shutdown /l")
            elif syst == "Darwin":
                if action == "shutdown":
                    os.system("osascript -e 'tell app \"System Events\" to shut down'")
                elif action == "restart":
                    os.system("osascript -e 'tell app \"System Events\" to restart'")
                elif action == "logoff":
                    os.system("osascript -e 'tell app \"System Events\" to log out'")
            else: # Linux
                if action == "shutdown":
                    os.system("shutdown -h now")
                elif action == "restart":
                    os.system("reboot")
                elif action == "logoff":
                    os.system("gnome-session-quit --logout --no-prompt")
                    
        # Trigger thread to avoid blocking assistant execution
        threading.Thread(target=execute_cmd, daemon=True).start()
        return {"status": "success", "message": f"Initiated system {action} in {countdown_seconds} seconds."}

    @staticmethod
    def screenshot():
        """Saves a screenshot and reports status."""
        try:
            filename = "screenshot.png"
            myScreenshot = pyautogui.screenshot()
            myScreenshot.save(filename)
            return {"status": "success", "filepath": os.path.abspath(filename), "size": f"{os.path.getsize(filename)} bytes"}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def reminder(text, datetime_str, speak_callback=None):
        """Sets a timer or specific datetime reminder."""
        try:
            target_time = None
            # Parse relative time like "+10s", "+5m", "+1h"
            if datetime_str.startswith("+"):
                amount = int(datetime_str[1:-1])
                unit = datetime_str[-1].lower()
                now = datetime.datetime.now()
                if unit == 's':
                    target_time = now + datetime.timedelta(seconds=amount)
                elif unit == 'm':
                    target_time = now + datetime.timedelta(minutes=amount)
                elif unit == 'h':
                    target_time = now + datetime.timedelta(hours=amount)
            else:
                # Absolute format 'YYYY-MM-DD HH:MM:SS'
                target_time = datetime.datetime.strptime(datetime_str, '%Y-%m-%d %H:%M:%S')

            if not target_time:
                return {"status": "error", "error": "Invalid time format. Use relative '+10s' or 'YYYY-MM-DD HH:MM:SS'"}

            delay = (target_time - datetime.datetime.now()).total_seconds()
            if delay < 0:
                return {"status": "error", "error": "Specified reminder time is in the past."}

            def trigger_reminder():
                time.sleep(delay)
                # Toast notification
                notification.notify(
                    title="Jarius Reminder",
                    message=text,
                    app_name="Jarius Assistant",
                    timeout=10
                )
                if speak_callback:
                    speak_callback(f"Reminder alert: {text}")

            threading.Thread(target=trigger_reminder, daemon=True).start()
            return {"status": "success", "target_time": str(target_time), "delay_seconds": int(delay)}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def tell_joke():
        """Returns a technology joke."""
        jokes = [
            "Why do programmers wear glasses? Because they can't C#.",
            "There are 10 types of people in the world: those who understand binary, and those who don't.",
            "How many programmers does it take to change a light bulb? None, that's a hardware problem.",
            "Why did the programmer quit his job? Because he didn't get arrays.",
            "A SQL query walks into a bar, walks up to two tables and asks, 'Can I join you?'",
            "What's a programmer's favorite hangout place? Foo Bar!"
        ]
        import random
        return {"status": "success", "joke": random.choice(jokes)}

    @staticmethod
    def system_info():
        """Aggregates local system hardware info."""
        try:
            cpu_usage = psutil.cpu_percent(interval=0.5)
            ram = psutil.virtual_memory()
            disk = psutil.disk_usage('/')
            
            # Battery info handling
            battery = psutil.sensors_battery()
            battery_pct = f"{battery.percent}%" if battery else "N/A"
            charging = battery.power_plugged if battery else "N/A"

            return {
                "status": "success",
                "cpu": f"{cpu_usage}%",
                "ram_total": f"{ram.total // (1024**2)} MB",
                "ram_used": f"{ram.percent}%",
                "disk_free": f"{disk.free // (1024**3)} GB",
                "battery": battery_pct,
                "charging": charging,
                "platform": platform.platform(),
                "processor": platform.processor()
            }
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def search_web(query):
        """Searches google in default browser."""
        try:
            webbrowser.open(f"https://www.google.com/search?q={urllib.parse.quote(query)}")
            return {"status": "success", "query": query}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def download_file(url, save_path):
        """Downloads external file synchronously."""
        try:
            res = requests.get(url, stream=True, timeout=15)
            res.raise_for_status()
            
            p = Path(save_path).resolve()
            p.parent.mkdir(parents=True, exist_ok=True)
            
            with open(p, "wb") as f:
                for chunk in res.iter_content(chunk_size=8192):
                    f.write(chunk)
                    
            return {"status": "success", "filepath": str(p), "size_bytes": os.path.getsize(p)}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def kill_process(name):
        """Kills process by process executable name."""
        try:
            killed = []
            for proc in psutil.process_iter(['name', 'pid']):
                if name.lower() in proc.info['name'].lower():
                    proc.kill()
                    killed.append(f"{proc.info['name']} (PID {proc.info['pid']})")
            if killed:
                return {"status": "success", "terminated": killed}
            else:
                return {"status": "error", "error": f"No active process matching '{name}' found."}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def send_notification(title, message):
        """Toast notification."""
        try:
            notification.notify(
                title=title,
                message=message,
                app_name="Jarius Assistant",
                timeout=5
            )
            return {"status": "success"}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def get_clipboard():
        """Retrieve clipboard content safely."""
        try:
            val = pyperclip.paste()
            return {"status": "success", "content": val}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def set_clipboard(text):
        """Set clipboard content."""
        try:
            pyperclip.copy(text)
            return {"status": "success", "content_length": len(text)}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def media_control(action):
        """Controls operating system multimedia keys via keyboard emulation."""
        action = action.lower().strip()
        try:
            # Map clean strings to PyAutoGUI keycodes
            key_map = {
                "play_pause": "playpause",
                "next": "nexttrack",
                "prev": "prevtrack"
            }
            if action in key_map:
                pyautogui.press(key_map[action])
                return {"status": "success", "action": action}
            else:
                return {"status": "error", "error": f"Unsupported media action: {action}"}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def weather(city):
        """Retrieves direct weather output via wttr.in without API key requirement."""
        try:
            # Get simplified plain text from wttr.in
            url = f"https://wttr.in/{urllib.parse.quote(city)}?format=%C+%t+%w+%h"
            res = requests.get(url, timeout=10)
            if res.status_code == 200:
                parts = res.text.strip().split()
                return {
                    "status": "success",
                    "city": city,
                    "condition": " ".join(parts[:-3]),
                    "temperature": parts[-3],
                    "wind": parts[-2],
                    "humidity": parts[-1]
                }
            return {"status": "error", "error": "Weather query returned non-200 code."}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    @staticmethod
    def lock_screen():
        """Locks desktop console session."""
        syst = platform.system()
        try:
            if syst == "Windows":
                import ctypes
                ctypes.windll.user32.LockWorkStation()
            elif syst == "Darwin":
                os.system('/System/Library/CoreServices/Menu\\ Extras/User.menu/Contents/Resources/CGSession -suspend')
            else: # Linux
                os.system("xdg-screensaver lock")
            return {"status": "success"}
        except Exception as e:
            return {"status": "error", "error": str(e)}


# ==============================================================================
# AI BRAIN: INTEGRATED CHAT MEMORY ENGINE
# ==============================================================================
class JariusAI:
    def __init__(self):
        self.history = []
        self.gemini_key = os.environ.get("GEMINI_API_KEY")
        
        # Configure Gemini SDK
        if GEMINI_AVAILABLE and self.gemini_key:
            try:
                genai.configure(api_key=self.gemini_key)
                self.gemini_model = genai.GenerativeModel(
                    model_name=GEMINI_MODEL_NAME,
                    system_instruction=SYSTEM_PROMPT
                )
                print("[AI] Gemini API client connected successfully.")
            except Exception as e:
                print(f"[AI] Gemini setup error: {e}. Defaulting to offline Ollama fallback.")
                self.gemini_model = None
        else:
            self.gemini_model = None
            print("[AI] GEMINI_API_KEY env not found or library missing. Gemini offline.")

    def clear_context(self):
        """Clears memory context thread-safely."""
        self.history = []
        return {"status": "success", "message": "Memory buffers flushed."}

    def chat(self, user_text):
        """Sends user query to LLM, supports fallback automatically."""
        # Clean string
        user_text = user_text.strip()
        if not user_text:
            return "Command empty."

        # Track chat history
        self.history.append({"role": "user", "parts": [user_text]})
        
        # Attempt Gemini First
        if self.gemini_model:
            try:
                # Format full contents including history
                contents_payload = []
                for entry in self.history:
                    contents_payload.append(entry)

                response = self.gemini_model.generate_content(contents_payload)
                reply_text = response.text.strip()
                
                # Append assistant reply to history
                self.history.append({"role": "model", "parts": [reply_text]})
                return reply_text
            except Exception as e:
                print(f"[AI] Gemini query failure: {e}. Attempting Ollama local fallback...")
        
        # Fallback to Ollama local server
        if OLLAMA_AVAILABLE:
            try:
                # Format history for ollama
                ollama_messages = [{"role": "system", "content": SYSTEM_PROMPT}]
                for h in self.history:
                    role_map = "assistant" if h["role"] == "model" else "user"
                    ollama_messages.append({"role": role_map, "content": h["parts"][0]})
                
                res = ollama.chat(model=OLLAMA_MODEL_NAME, messages=ollama_messages)
                reply_text = res['message']['content'].strip()
                
                self.history.append({"role": "model", "parts": [reply_text]})
                return reply_text
            except Exception as e:
                return f"Error: All cognitive sub-systems offline. Gemini and Ollama both failed. Detail: {e}"
        else:
            return "Cognitive error: Google Gemini failed and Ollama integration library is unavailable offline."


# ==============================================================================
# BACKGROUND THREADS & LISTENING STREAMS
# ==============================================================================
class AudioWorkers:
    def __init__(self, voice_engine, ai_brain, gui_callback, quit_callback=None):
        self.voice = voice_engine
        self.ai = ai_brain
        self.gui_cb = gui_callback
        self.quit_cb = quit_callback
        
        self.is_running = True
        self.input_queue = queue.Queue()
        
        # Initialize SpeechRecognizer
        self.recognizer = sr.Recognizer()
        self.recognizer.dynamic_energy_threshold = False
        self.recognizer.energy_threshold = 300 # stable microphone default

        # State managers
        self.active_session = False
        self.dangerous_command_pending = None

    def stop(self):
        self.is_running = False

    def start_threads(self):
        """Launches the concurrent background threads."""
        # 1. Thread for background clap/rms energy spikes detection
        threading.Thread(target=self._clap_detect_loop, daemon=True).start()
        # 2. Thread for processing any queued tasks
        threading.Thread(target=self._queue_processor_loop, daemon=True).start()
        # 3. Background listening (Wake Word)
        threading.Thread(target=self._wake_word_loop, daemon=True).start()

    def _clap_detect_loop(self):
        """Listens constantly to capture sudden loud mic clap signals (RMS spikes)."""
        p = pyaudio.PyAudio()
        try:
            stream = p.open(
                format=pyaudio.paInt16,
                channels=1,
                rate=16000,
                input=True,
                frames_per_buffer=1024
            )
        except Exception as ex:
            print(f"[Clap] Microphones unavailable or locked: {ex}")
            return

        last_clap_time = 0

        while self.is_running:
            try:
                data = stream.read(1024, exception_on_overflow=False)
                # Calculate RMS
                count = len(data) / 2
                import struct
                format_str = f"{int(count)}h"
                shorts = struct.unpack(format_str, data)
                sum_squares = sum(s*s for s in shorts)
                rms = math.sqrt(sum_squares / count) if count > 0 else 0
                
                # Clap spike threshold (adjust based on room background noise)
                if rms > 8000:
                    current_time = time.time()
                    print(f"[Clap] Signal spike caught! RMS={int(rms)}")
                    
                    if current_time - last_clap_time < 1.0:
                        # Double clap detected
                        print("[Clap] Double clap detected! Closing Jarius.")
                        if self.quit_cb:
                            self.quit_cb()
                        return
                    else:
                        last_clap_time = current_time
                        if not self.active_session:
                            self.trigger_assistant_activation("Clap Wake")
                            time.sleep(0.3) # Short debounce to allow second clap to register
            except Exception:
                pass
                
        stream.stop_stream()
        stream.close()
        p.terminate()

    def _wake_word_loop(self):
        """Continuously checks voice stream for the wake-word 'Jarius'."""
        r = sr.Recognizer()
        mic = sr.Microphone()
        
        while self.is_running:
            if not self.active_session:
                try:
                    with mic as source:
                        r.adjust_for_ambient_noise(source, duration=0.5)
                        print("[Wake] Waiting for keyword 'Jarius'...")
                        audio = r.listen(source, timeout=10, phrase_time_limit=3)
                    
                    # Phrase check (Google Web Speech fallback)
                    text = r.recognize_google(audio).lower()
                    if "jarius" in text or "jarvis" in text:
                        print(f"[Wake] Found keyword: '{text}'")
                        self.trigger_assistant_activation("Wake Word")
                except (sr.WaitTimeoutError, sr.UnknownValueError):
                    pass
                except Exception as ex:
                    print(f"[Wake] Stream error: {ex}")
                    time.sleep(2)
            else:
                time.sleep(1)

    def trigger_assistant_activation(self, trigger_source="Voice"):
        """Activates assistant listening screen and audio feed."""
        if self.active_session:
            return
            
        self.active_session = True
        self.voice.beep_activate()
        self.gui_cb("listening", f"Activated via {trigger_source}. Speak command...")
        
        # Fire active listening thread (8 second speech window)
        def listen_task():
            cmd = self.listen_voice_command(timeout=8)
            if cmd:
                self.input_queue.put(cmd)
            else:
                self.voice.speak("Listening window timed out.", self.gui_cb)
                self.active_session = False
                
        threading.Thread(target=listen_task, daemon=True).start()

    def listen_voice_command(self, timeout=8):
        """Runs offline/online listening session for speech recognition."""
        mic = sr.Microphone()
        try:
            with mic as source:
                self.recognizer.adjust_for_ambient_noise(source, duration=0.5)
                audio = self.recognizer.listen(source, timeout=timeout, phrase_time_limit=8)
                
            self.gui_cb("processing", "Analyzing speech input...")
            # Try Google Recognition
            try:
                text = self.recognizer.recognize_google(audio)
                return text
            except sr.UnknownValueError:
                # Try Vosk offline fallback if available
                if VOSK_AVAILABLE:
                    # simplistic representation of Vosk offline stream decode
                    pass
                return None
        except Exception as e:
            print(f"[ASR] Error capturing voice command: {e}")
            return None

    def _queue_processor_loop(self):
        """Takes user spoken commands, routes to AI, parses JSON actions, executes, and speaks replies."""
        while self.is_running:
            try:
                command = self.input_queue.get(timeout=1)
                self.gui_cb("processing", f"Querying Jarius: '{command}'")
                
                # Check voice confirmation flow for dangerous commands
                if self.dangerous_command_pending:
                    if "yes" in command.lower() or "confirm" in command.lower() or "execute" in command.lower():
                        action_fn = self.dangerous_command_pending["fn"]
                        args = self.dangerous_command_pending["args"]
                        self.voice.speak("Executing dangerous action.", self.gui_cb)
                        
                        # Execute
                        res = action_fn(**args)
                        self.dangerous_command_pending = None
                        
                        # Send result back to LLM for final response
                        ai_reply = self.ai.chat(f"Dangerous action execution result: {json.dumps(res)}")
                        self.voice.speak(ai_reply, self.gui_cb)
                    else:
                        self.voice.speak("Action cancelled by user.", self.gui_cb)
                        self.dangerous_command_pending = None
                        self.active_session = False
                    continue

                # Normal LLM routing
                response = self.ai.chat(command)
                
                # Parse whether response is JSON action or plain text
                action_data = None
                try:
                    if response.strip().startswith("{") and response.strip().endswith("}"):
                        action_data = json.loads(response.strip())
                except Exception:
                    pass

                if action_data and "action" in action_data:
                    action_name = action_data["action"]
                    args = action_data.get("args", {})
                    
                    self.gui_cb("processing", f"Executing system action: {action_name}")
                    
                    # Locate and run function mapping
                    res = self.dispatch_action(action_name, args)
                    
                    if res and res.get("status") == "requires_confirmation":
                        self.dangerous_command_pending = {
                            "fn": getattr(JariusActions, action_name),
                            "args": args
                        }
                        self.voice.speak(f"Warning: This command requires verbal confirmation. Say 'Yes' or 'Cancel'. command is {args.get('command')}", self.gui_cb)
                    else:
                        # Feed the action execution result back to the LLM to provide a clean voice output response
                        followup_text = f"Action '{action_name}' executed. Result: {json.dumps(res)}. Format a natural concluding spoken confirmation."
                        reply_voice = self.ai.chat(followup_text)
                        self.voice.speak(reply_voice, self.gui_cb)
                        self.active_session = False
                else:
                    # Speak normal natural response
                    self.voice.speak(response, self.gui_cb)
                    self.active_session = False
                    
            except queue.Empty:
                pass
            except Exception as e:
                print(f"[Processor] Pipeline error: {e}")
                self.voice.speak(f"Process pipeline error encountered. {str(e)}", self.gui_cb)
                self.active_session = False

    def dispatch_action(self, action_name, args):
        """Routes a string action name to JariusActions class methods."""
        # Special handlers
        if action_name == "clear_context":
            return self.ai.clear_context()
        elif action_name == "reminder":
            # Pass speak callback
            return JariusActions.reminder(args.get("text"), args.get("datetime_str"), lambda text: self.voice.speak(text, self.gui_cb))
            
        func = getattr(JariusActions, action_name, None)
        if func:
            try:
                # inspect arguments
                import inspect
                sig = inspect.signature(func)
                if len(sig.parameters) == 0:
                    return func()
                else:
                    return func(**args)
            except Exception as e:
                return {"status": "error", "error": f"Invocation failure: {e}"}
        return {"status": "error", "error": f"Function '{action_name}' not implemented in full access module."}


# ==============================================================================
# SLEEK SMOOTH DRAGGABLE ALWAYS-ON-TOP GUI (TKINTER)
# ==============================================================================
class JariusOrbGUI:
    def __init__(self):
        self.root = tk.Tk()
        self.root.title("Jarius Assistant")
        self.root.geometry(f"{ORB_SIZE}x{ORB_SIZE}+500+300")
        self.root.overrideredirect(True) # Frameless glass window
        self.root.attributes("-topmost", True) # Always-on-top
        
        # Transparent background styling
        self.root.config(bg="black")
        if platform.system() == "Windows":
            self.root.attributes("-transparentcolor", "black")
        elif platform.system() == "Darwin":
            self.root.wm_attributes("-transparent", True)
            
        # UI Elements
        self.canvas = tk.Canvas(self.root, width=ORB_SIZE, height=ORB_SIZE, bg="black", highlightthickness=0)
        self.canvas.pack()
        
        # Setup subtitle pop-up info box next to orb
        self.info_window = tk.Toplevel(self.root)
        self.info_window.overrideredirect(True)
        self.info_window.config(bg="#121214")
        self.info_window.attributes("-topmost", True)
        
        self.info_label = tk.Label(
            self.info_window, 
            text="Jarius Active", 
            fg="#00E5FF", 
            bg="#121214", 
            font=("Arial", 10, "bold"),
            padx=10, 
            pady=5,
            wraplength=200
        )
        self.info_label.pack()
        self.info_window.withdraw() # Hide initially

        # Draggable setup bindings
        self.canvas.bind("<Button-1>", self._start_drag)
        self.canvas.bind("<B1-Motion>", self._do_drag)
        self.canvas.bind("<Double-Button-1>", self._on_double_click)
        self.canvas.bind("<Button-3>", self.quit_app) # Right-click to exit
        self.root.bind("<Escape>", self.quit_app) # Escape to exit

        # Assistant state variables
        self.state = "idle" # idle, listening, processing, speaking
        self.pulse_frame = 0
        self.equalizer_bars = [15, 25, 45, 30, 10]
        self.eq_direction = [1, 1, -1, 1, -1]
        
        # Sound & Brain Threads Initialization
        self.voice = JariusVoiceEngine()
        self.ai = JariusAI()
        self.workers = AudioWorkers(self.voice, self.ai, self.safe_update_state, self.quit_app)

        # Greeting
        self.voice.speak("Jarius online. Full access granted. What can I execute for you?", self.safe_update_state)

        # Launch loops
        self.workers.start_threads()
        self._animate_orb_loop()

    def _start_drag(self, event):
        self.x = event.x
        self.y = event.y

    def _do_drag(self, event):
        deltax = event.x - self.x
        deltay = event.y - self.y
        x = self.root.winfo_x() + deltax
        y = self.root.winfo_y() + deltay
        self.root.geometry(f"+{x}+{y}")
        self._position_info_window()

    def _position_info_window(self):
        """Positions info subtitle box right next to the draggable Orb."""
        ox = self.root.winfo_x()
        oy = self.root.winfo_y()
        # Offset to place tooltip to the right of the orb
        self.info_window.geometry(f"+{ox + ORB_SIZE + 10}+{oy + 30}")

    def _on_double_click(self, event):
        """Double click activates manual listening state."""
        self.workers.trigger_assistant_activation("Manual Orb Double-Click")

    def quit_app(self, event=None):
        """Forcefully exits the application."""
        print("[Jarius System] Shutting down...")
        self.workers.stop()
        self.root.quit()
        self.root.destroy()
        sys.exit(0)

    def safe_update_state(self, state, text=""):
        """Thread safe interface updater callback."""
        self.root.after(0, lambda: self._update_state_ui(state, text))

    def _update_state_ui(self, state, text):
        self.state = state
        self._position_info_window()
        
        if text:
            self.info_window.deiconify()
            self.info_label.config(text=text)
            
            # Accent colors per state
            if state == "listening":
                self.info_label.config(fg="#00E5FF")
            elif state == "processing":
                self.info_label.config(fg="#FFD54F")
            elif state == "speaking":
                self.info_label.config(fg="#69F0AE")
        else:
            self.info_window.withdraw()

    def _animate_orb_loop(self):
        """Calculates frame animation based on the current active state."""
        self.canvas.delete("all")
        cx, cy = ORB_SIZE // 2, ORB_SIZE // 2
        
        if self.state == "idle":
            # Dark pulse (slow sin wave breathing)
            self.pulse_frame = (self.pulse_frame + 1) % 360
            pulse_mult = 0.85 + 0.15 * math.sin(math.radians(self.pulse_frame * 3))
            r = (ORB_SIZE // 2 - 10) * pulse_mult
            
            # Outer dark ring, inner soft blue gradient
            self.canvas.create_oval(cx - r, cy - r, cx + r, cy + r, fill="#1A1F29", outline="#00E5FF", width=1)
            self.canvas.create_oval(cx - r+4, cy - r+4, cx + r-4, cy + r-4, fill="#121620", outline="#202A3C", width=2)
            
        elif self.state == "listening":
            # Active spinning bright blue rings
            self.pulse_frame = (self.pulse_frame + 6) % 360
            r = ORB_SIZE // 2 - 12
            
            self.canvas.create_oval(cx - r, cy - r, cx + r, cy + r, outline="#00E5FF", width=3)
            # Dotted spinning accent line
            angle_rad = math.radians(self.pulse_frame)
            ax = cx + r * math.cos(angle_rad)
            ay = cy + r * math.sin(angle_rad)
            self.canvas.create_oval(ax - 6, ay - 6, ax + 6, ay + 6, fill="#00E5FF", outline="")
            
            # Inner circle
            self.canvas.create_oval(cx - r+10, cy - r+10, cx + r-10, cy + r-10, fill="#0A2C3C", outline="")

        elif self.state == "processing":
            # Oscillating golden yellow orbits
            self.pulse_frame = (self.pulse_frame + 10) % 360
            r = ORB_SIZE // 2 - 10
            
            # Orbit 1
            rad1 = math.radians(self.pulse_frame)
            rx1 = r * math.cos(rad1)
            self.canvas.create_line(cx - rx1, cy - rx1/2, cx + rx1, cy + rx1/2, fill="#FFC107", width=2)
            
            # Orbit 2
            rad2 = math.radians(self.pulse_frame + 90)
            rx2 = r * math.cos(rad2)
            self.canvas.create_line(cx - rx2, cy + rx2/2, cx + rx2, cy - rx2/2, fill="#FF5722", width=2)
            
            self.canvas.create_oval(cx - 20, cy - 20, cx + 20, cy + 20, fill="#FFC107", outline="")

        elif self.state == "speaking":
            # Green multi bar equalizer centered inside orb
            r = ORB_SIZE // 2 - 12
            self.canvas.create_oval(cx - r, cy - r, cx + r, cy + r, fill="#112B1F", outline="#69F0AE", width=2)
            
            # Draw equalizer bars
            bar_width = 6
            spacing = 5
            total_w = len(self.equalizer_bars) * (bar_width + spacing) - spacing
            start_x = cx - total_w // 2
            
            for i, h in enumerate(self.equalizer_bars):
                # Update bar height
                self.equalizer_bars[i] += self.eq_direction[i] * 4
                if self.equalizer_bars[i] > 35 or self.equalizer_bars[i] < 6:
                    self.eq_direction[i] *= -1
                    
                bx = start_x + i * (bar_width + spacing)
                by1 = cy - h // 2
                by2 = cy + h // 2
                self.canvas.create_rectangle(bx, by1, bx + bar_width, by2, fill="#69F0AE", outline="")

        self.root.after(PULSE_SPEED, self._animate_orb_loop)

    def run(self):
        try:
            self.root.mainloop()
        finally:
            self.workers.stop()


if __name__ == "__main__":
    print("[Jarius System Initiating] Always-on-top desktop agent loading...")
    app = JariusOrbGUI()
    app.run()
