# CLAUDE.md & AI Operating Guidelines — FlashDL

This is the single guide for all AI agents working in this repository.

> [!IMPORTANT]
> **MANDATORY PRE-FLIGHT DIRECTIVE**:
> **Any AI agent working on FlashDL MUST read `CLAUDE.md` before initiating ANY fix, update, refactor, or edit.**
> Before changing code, inspect the target source files (`app.py`, `static/js/app.js`, `index.html`, etc.) to confirm existing contracts, schemas, and dependencies. Never write blind patches.
> Built in alignment with the [Claude Code Agentic Architecture](https://code.claude.com/docs/en/how-claude-code-works).

---

## 1. Project Overview & Architecture

**FlashDL** is a multi-platform social media video and image downloader application featuring server-side media processing and audio/video stream merging.

### Tech Stack
- **Backend**: Python 3.10+ (3.11+ recommended), Flask, Flask-CORS, Gunicorn (Linux/macOS only; it does not run on Windows)
- **Extraction Engine**: `yt-dlp` (generic platforms: YouTube, Facebook, TikTok, Instagram, Pinterest, X)
- **Custom Scraper**: `RedditScraper` in `app.py` (JSON API extraction + fallback handling for 403s and galleries)
- **Media Engine**: FFmpeg (merges separate DASH video/audio streams into MP4), located by `get_ffmpeg_path()` in `app.py`
- **Streaming Protocol**: Server-Sent Events (SSE) via `/stream-download`
- **Frontend**: Single-page app with HTML5 (`index.html`), Vanilla JavaScript (`static/js/app.js`), Materialize CSS (`static/css/style.css`), and assets in `/assets/`

### Key Routes in `app.py`
| Route | Method | Purpose |
|---|---|---|
| `/` | `GET` | Health check & FFmpeg status indicator (`OK` or `MISSING`) |
| `/index.html` | `GET` | Serves main UI (not included in the Docker image) |
| `/extract` | `POST` | Metadata & format extraction (`{ url: "..." }` -> JSON) |
| `/stream-download`| `GET` | SSE progress stream (`status`: downloading, processing, completed, error) |
| `/download_media` | `GET` | Downloads completed file from system temp directory |
| `/process_merge`  | `GET` | Direct synchronous download & merge endpoint |
| `/assets/<path>`  | `GET` | Static platform icons and images |
| `/static/<path>`  | `GET` | CSS and JavaScript bundles |

---

## 2. How to Run & Test FlashDL

### Prerequisites
1. **Python**: 3.10 or higher (3.11+ recommended: current `yt-dlp` needs it, and YouTube works fully only there).
2. **FFmpeg**: **Required** for merging video and audio streams (especially 1080p/4K YouTube and Reddit videos), but no separate install is needed. `requirements.txt` includes `imageio-ffmpeg`, which bundles a binary. `get_ffmpeg_path()` uses a system `ffmpeg` on `PATH` first, then the bundled one.
3. **JavaScript runtime**: Deno or Node.js 22+, required by `yt-dlp` for YouTube.

### Running Locally (Native Python)
```bash
# 1. Create and activate a virtual environment
python -m venv venv
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# Windows (CMD):
.\venv\Scripts\activate.bat
# Linux / macOS:
source venv/bin/activate

# 2. Install dependencies & ensure latest yt-dlp
pip install -r requirements.txt
pip install -U "yt-dlp[default]"

# 3. Start development server
python app.py
```
- Open in browser: `http://localhost:5000/index.html`
- Health check: `http://localhost:5000/` (verify FFmpeg status displays `OK`)

### Running with Docker (Recommended for Isolated Testing)
The image (`python:3.14-slim`) includes FFmpeg and Deno. It serves **only the API**: `.dockerignore` deliberately excludes `index.html` and `static/`, because the backend is hosted on Render without the UI. The current build has not been tested yet.
```bash
# Build the Docker image
docker build -t flashdl .

# Run the container mapping port 5000
docker run -p 5000:5000 flashdl
```
Health check: `http://localhost:5000/` (`/index.html` returns 404 in the container; run natively to use the UI)

A local `cookies.txt` is not copied into the image. Mount it (writable, because `yt-dlp` saves to it) and set `COOKIES_FILE` to its path in the container.

### Quick Verification & Smoke Testing
```bash
# Verify Python syntax
python -m py_compile app.py

# Verify health endpoint & FFmpeg detection
curl -s http://localhost:5000/

# Test metadata extraction endpoint
curl -X POST http://localhost:5000/extract -H "Content-Type: application/json" -d "{\"url\":\"https://www.youtube.com/watch?v=dQw4w9WgXcQ\"}"
```

---

## 3. How Any AI Must Work on This Project

Every AI agent (Claude Code, Cursor, Copilot, Antigravity, etc.) must follow the **Agentic Loop** protocol:

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│ 1. Gather Context │ ──> │ 2. Plan Action  │ ──> │ 3. Atomic Edit  │
└─────────────────┘     └─────────────────┘     └─────────────────┘
         ▲                                                │
         │             ┌─────────────────┐                │
         └──────────── │ 4. Verify & Test│ <──────────────┘
                       └─────────────────┘
```

### Protocol Steps

#### Step 1: Context Gathering (Read First, Never Guess)
- Use ripgrep or search tools to inspect relevant files before modifying.
- Always check both `app.py` and `static/js/app.js` when altering API payloads, status strings, or SSE event keys.
- Do not make assumptions about external platform behaviors; social media endpoints change frequently.

#### Step 2: Plan & Safeguard Checkpoints
- Break non-trivial tasks into distinct, reviewable modifications.
- File edits must be reversible (checkpoints / git snapshots).
- Avoid destructive commands (`rm -rf`, force pushes, deleting temp directories indiscriminately).

#### Step 3: Implement Atomic Changes
- Maintain backward compatibility of endpoints (`/extract`, `/stream-download`, `/download_media`).
- Ensure all newly introduced code maintains strict typing, docstrings, and robust exception handling.

#### Step 4: Verify & Validate
- Execute `python -m py_compile app.py` after editing backend code.
- Test that FFmpeg availability checks (`is_ffmpeg_installed()`) behave gracefully when FFmpeg is missing.
- Inspect network error responses to ensure user-facing errors are sanitized through `get_friendly_error()`.

---

## 4. Critical Rules & Guardrails for Future AIs

1. **Keep `yt-dlp` Modern**:
   Platforms frequently update anti-bot and DRM checks. Whenever touching extraction routines, ensure `yt-dlp` updates are tested (`pip install -U "yt-dlp[default]"`). Avoid hardcoding fragile CSS/HTML scraping when `yt-dlp` extractors or official JSON feeds exist.

2. **Temporary File Hygiene**:
   Downloaded segments and merged outputs reside in `tempfile.gettempdir()`.
   - Never write persistent download chunks to project root or git-tracked folders.
   - Any custom worker or thread merging files must guarantee intermediate files (e.g. `vpath`, `apath`) are removed in a `finally:` block.
   - Path traversal prevention: filenames received via query params (like `/download_media?filename=...`) **must** be sanitized with `os.path.basename(fn)`.

3. **FFmpeg Graceful Degradation**:
   Always get the executable from `get_ffmpeg_path()` before attempting subprocess calls; never hardcode `ffmpeg`, because the bundled binary is not on `PATH`. If it returns `None`:
   - Provide fallback copy where possible (or return a structured, friendly error).
   - Never let `subprocess.run` raise an unhandled exception or hang indefinitely (always set `timeout=180` or appropriate timeout).

4. **SSE Event Stream Contract**:
   The frontend (`static/js/app.js`) listens for SSE events formatted as:
   `data: {"status": "downloading"|"processing"|"completed"|"error", "percent": number, "msg": string, "filename": string, "error": string}`
   - Any new or updated progress stages must conform to this schema.
   - Keep heartbeat ping (`: ping\n\n`) to prevent connection timeouts on slow downloads.

5. **Platform Constraints & Security**:
   - `BLOCKED_PLATFORMS`: LinkedIn is intentionally blocked due to strict bot prevention. Respect this or provide explicit platform warnings.
   - `STEALTH_HEADERS`: User-agent and headers in `STEALTH_HEADERS` must be preserved to prevent instant 403 Forbidden errors.
   - URL validation: Never trust user URLs blindly; reject non-HTTP(S) protocols and prevent SSRF targeting loopback/internal VPCs.

---

## 5. Compaction Instructions (Context Memory Retention)

When Claude Code or any AI agent reaches context window limits and compacts the conversation:
- **Preserve**: Architecture patterns, active bug descriptions, exact error messages, FFmpeg handling nuances, and API response schema contracts.
- **Discard**: Raw HTML dumps, verbose multi-line yt-dlp logs, redundant directory listings, and duplicate command output.

