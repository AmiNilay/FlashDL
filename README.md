# FlashDL - Social Media Video and Image Downloader

FlashDL is a web app for downloading videos and images from social media. Paste a link, and the Flask backend finds the media with **yt-dlp**, merges separate video and audio streams with **FFmpeg**, and sends the finished file to your browser.

You run it yourself: one Python process serves both the API and the web page.

---

## Features

- **Best available quality**: downloads the highest-resolution video and the best audio stream, then merges them into an MP4 on the server. This covers 1080p and 4K where the platform offers them.
- **Images as well as videos**: detects which one a link contains and downloads it.
- **Reddit fallback**: reads Reddit's JSON API first and switches to yt-dlp's Reddit extractor if that request fails.
- **Live progress**: the server streams download and merge progress to the page with Server-Sent Events.
- **Responsive page** with dark and light themes.
- **Local history and collections**: after you "sign in", the page remembers your last 15 links and any collections you save. This is not a real account. There is no password or server-side user, and everything is kept in your browser's `localStorage`.

FlashDL saves video or images only. It has no audio-only or MP3 option, and it takes one image from a gallery post.

---

## Supported Platforms

| Platform | Status |
|---|---|
| YouTube | Supported. Needs Deno or Node.js 22+ on the server |
| TikTok, Pinterest | Supported |
| Reddit | Supported, but Reddit often blocks anonymous requests, so many posts need [cookies](#cookies-for-login-only-content) |
| Instagram, Facebook, X (Twitter) | Supported, but many posts need [cookies](#cookies-for-login-only-content) |
| Threads | Experimental. yt-dlp has no dedicated Threads extractor, so expect failures |
| LinkedIn | Blocked. The API rejects LinkedIn links |

Platforms change often, so any of these can stop working until yt-dlp is updated.

---

## Technology Stack

- **Backend**: Python, Flask, Flask-CORS, Flask-Limiter
- **Media extraction**: yt-dlp
- **Media processing**: FFmpeg
- **Frontend**: HTML5, CSS3, vanilla JavaScript, Materialize CSS

---

## Installation

### Prerequisites

- **Git**
- **Python 3.10 or newer**. Use 3.11 or newer if you can: current yt-dlp releases need it, and YouTube works fully only there. Python 3.10 stays on an older yt-dlp release.
- **[Deno](https://deno.com/) or [Node.js](https://nodejs.org/) 22+**, for YouTube.

You do not need to install FFmpeg. The Python dependencies include a copy (about 101 MB installed). If `ffmpeg` is already on your `PATH`, FlashDL uses that one instead.

### 1. Clone the repository

```bash
git clone https://github.com/AmiNilay/FlashDL.git
cd FlashDL
```

### 2. Create and activate a virtual environment

Windows (PowerShell):

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```

In Command Prompt, activate it with `venv\Scripts\activate.bat` instead.

Linux / macOS:

```bash
python3 -m venv venv
source venv/bin/activate
```

### 3. Install the dependencies

```bash
pip install -r requirements.txt
```

### 4. Start the server

```bash
python app.py
```

- Web page: <http://localhost:5000/index.html>
- Health check: <http://localhost:5000/>, which should show `FlashDL API. FFmpeg: OK`

The server listens on all network interfaces, so other devices on your network can reach it.

To use another port, set the `PORT` environment variable and change `BASE_URL` at the top of `static/js/app.js` to match. The page sends its requests to that address.

### Keep yt-dlp up to date

If downloads suddenly start failing, update yt-dlp first:

```bash
pip install -U "yt-dlp[default]"
```

Keep the `[default]` part. It installs the extra package that YouTube support needs.

---

## Cookies for Login-Only Content

Instagram, Facebook, X and some Reddit posts are often shown only to logged-in users. To download those, export the cookies from your **own** logged-in browser session in Netscape format, for example with a "Get cookies.txt" browser extension.

Save the file as `cookies.txt` in the project folder and FlashDL picks it up automatically. To keep it somewhere else, set `COOKIES_FILE` before starting the server:

```bash
# Linux / macOS
export COOKIES_FILE=/secure/path/to/cookies.txt
python app.py
```

```powershell
# Windows (PowerShell)
$env:COOKIES_FILE = "C:\secure\path\to\cookies.txt"
python app.py
```

- Treat this file like a password: anyone who has it can use your accounts. `cookies.txt` is in `.gitignore`, but a file with another name is not.
- The file must be writable. yt-dlp saves updated cookies back to it, and downloads fail if it cannot.

---

## Docker (API Only)

The Docker image runs the **backend API without the web page**. `.dockerignore` leaves out `index.html` and `static/` on purpose, because the backend is hosted separately on Render. In the container, `/index.html` returns 404. To use the web page, [run FlashDL with Python](#installation).

The image is based on `python:3.14-slim` and includes FFmpeg, Deno and Gunicorn.

> **Note:** the current Dockerfile has not been test-built yet. If the build fails, please open an issue.

```bash
docker build -t flashdl .
docker run -d -p 5000:5000 --name flashdl-app flashdl
```

Check that it is running at <http://localhost:5000/>. To stop and remove it:

```bash
docker stop flashdl-app
docker rm flashdl-app
```

### Cookies in Docker

A local `cookies.txt` is never copied into the image. Mount it when you start the container and point `COOKIES_FILE` at it:

```bash
docker run -d -p 5000:5000 --name flashdl-app \
  -v "$(pwd)/cookies.txt:/app/cookies.txt" \
  -e COOKIES_FILE=/app/cookies.txt \
  flashdl
```

Do not mount it read-only (`:ro`), because yt-dlp writes to it. In PowerShell, put the command on one line and use `${PWD}` instead of `$(pwd)`.

### Gunicorn without Docker

On Linux or macOS you can run the same server directly. Gunicorn does not run on Windows; use `python app.py` there.

```bash
gunicorn --workers 2 --timeout 180 --bind 0.0.0.0:5000 app:app
```

---

## API

| Route | Method | Purpose | Limit per client |
|---|---|---|---|
| `/` | GET | Health check and FFmpeg status | 200/hour |
| `/extract` | POST | Title, thumbnail and media type for `{"url": "..."}` | 10/minute |
| `/stream-download?url=...` | GET | Downloads on the server and streams progress (SSE) | 10/minute |
| `/download_media?filename=...` | GET | Returns a finished file, named in the last progress event | 30/minute |
| `/process_merge?url=...` | GET | Downloads and returns the file in one request | 6/minute |

Finished files are written to the system temp folder. FlashDL does not delete them, so clear that folder from time to time on a long-running server.

---

## Project Structure

```text
FlashDL/
├── app.py                 # Flask app: routes, Reddit scraper, yt-dlp and FFmpeg handling
├── index.html             # Web page
├── static/
│   ├── css/style.css      # Styles and themes
│   └── js/app.js          # Page logic and progress handling
├── assets/                # Platform logos
├── requirements.txt       # Python dependencies
├── Dockerfile             # API-only image
├── .dockerignore
├── .gitignore
├── CLAUDE.md              # Guidelines for AI coding agents
└── README.md
```

If you work on this repository with an AI coding agent, have it read [`CLAUDE.md`](./CLAUDE.md) first.

---

## Future Improvements

- Playlist downloading
- Batch URL processing
- Subtitle downloading
- Download scheduling
- User accounts and cloud history
- Browser extension
- Download queue management

---

## License and Usage

This project is intended for educational and personal use only.

Users are responsible for complying with the terms of service and copyright policies of the respective platforms. FlashDL is not affiliated with any of them.

---

## Developed By

**Nilay Naha**
