import os
import re
import json
import uuid
import shutil
import tempfile
import queue
import threading
import time
import subprocess
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from flask import Flask, request, jsonify, send_file, Response, send_from_directory
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
import yt_dlp
from yt_dlp.postprocessor.ffmpeg import FFmpegPostProcessor

try:
    import imageio_ffmpeg
except ImportError:
    imageio_ffmpeg = None

app = Flask(__name__)
CORS(app)

limiter = Limiter(
    app=app,
    key_func=get_remote_address,
    default_limits=["200 per hour"],
    storage_uri="memory://",
)


@app.errorhandler(429)
def ratelimit_handler(e):
    """Friendly, contract-compliant response when a client is sending requests too fast."""
    msg = "You're going a bit fast — please wait a moment and try again."
    if request.path == '/extract':
        return jsonify(success=False, error=msg, rate_limited=True), 429
    return msg, 429

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
TMP_DIR  = tempfile.gettempdir()

# Optional cookie jar (Netscape format) for platforms that wall off content
# behind a login (Instagram, Facebook, X/Twitter). Never commit this file —
# point COOKIES_FILE at a path injected at deploy time (secret file / volume).
COOKIES_FILE = os.environ.get('COOKIES_FILE', os.path.join(BASE_DIR, 'cookies.txt'))

STEALTH_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
}

UNSTABLE_PLATFORMS = {'threads'}
BLOCKED_PLATFORMS  = {'linkedin'}

BLOCKED_MESSAGES = {
    'linkedin': (
        "LinkedIn blocks automated downloads. "
        "Video and image extraction from LinkedIn is not supported. "
        "Please try a link from Reddit, TikTok, Pinterest, X, Facebook, or Threads instead."
    ),
}


def get_ffmpeg_path():
    """Return an FFmpeg executable: a system install first, else the imageio-ffmpeg binary.

    Returns None when neither is available.
    """
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg
    if imageio_ffmpeg is None:
        return None
    try:
        return imageio_ffmpeg.get_ffmpeg_exe()
    except (RuntimeError, OSError):
        return None


def is_ffmpeg_installed():
    return get_ffmpeg_path() is not None


def fetch_with_retry(url, headers=None, retries=3):
    hdrs = headers or STEALTH_HEADERS
    for attempt in range(retries):
        try:
            req = Request(url, headers=hdrs)
            with urlopen(req, timeout=20) as resp:
                return resp.read()
        except HTTPError as e:
            if e.code == 429 and attempt < retries - 1:
                time.sleep(2 ** (attempt + 1))
                continue
            raise
        except (URLError, TimeoutError):
            if attempt < retries - 1:
                time.sleep(2 ** (attempt + 1))
                continue
            raise


def detect_platform(url):
    u = url.lower()
    if 'reddit.com' in u or 'redd.it' in u:     return 'reddit'
    if 'tiktok.com' in u:                        return 'tiktok'
    if 'pinterest.com' in u or 'pin.it' in u:   return 'pinterest'
    if 'facebook.com' in u or 'fb.watch' in u:  return 'facebook'
    if 'threads.net' in u:                       return 'threads'
    if 'linkedin.com' in u:                      return 'linkedin'
    if 'x.com' in u or 'twitter.com' in u:      return 'x'
    return 'generic'


def check_blocked(url):
    """Returns error tuple if platform is blocked, else None."""
    platform = detect_platform(url)
    if platform in BLOCKED_PLATFORMS:
        msg = BLOCKED_MESSAGES.get(platform, f"{platform.capitalize()} downloads are not supported.")
        return jsonify(success=False, error=msg, platform=platform, not_supported=True), 422
    return None


def get_friendly_error(raw_error, platform):
    err = str(raw_error).lower()
    if platform == 'linkedin':
        return BLOCKED_MESSAGES['linkedin']
    if platform == 'threads':
        return "Threads extraction failed. Meta may be blocking automated requests. Try again later."
    if 'the downloaded file is empty' in err or 'empty' in err:
        return "The media download was interrupted or empty. Please try again."
    if 'winerror 32' in err or 'used by another process' in err:
        return "File is temporarily locked by system. Please wait a moment and try again."
    if 'no video formats' in err or 'unable to extract video' in err:
        return "No downloadable media found at this link."
    if '429' in err or 'too many requests' in err:
        return "Rate limited by the platform. Please wait a minute and try again."
    if '403' in err or 'forbidden' in err:
        return "Access denied. This content may be private or geo-restricted."
    if 'login' in err or 'logged-in' in err or 'sign in' in err or '401' in err or 'cookies' in err:
        return "This content requires a logged-in session on the platform and can't be fetched anonymously."
    if 'not found' in err or '404' in err:
        return "Content not found. The link may be broken or the post was deleted."
    if 'private' in err:
        return "This content is private and cannot be accessed."
    if 'geo' in err or 'country' in err or 'blocked' in err:
        return "This content is geo-restricted and not available in your region."
    return "Unable to extract media from this link. Please check the URL and try again."


# ─────────────────────────────────────────────────────────────────
#  STATIC FILE SERVING
# ─────────────────────────────────────────────────────────────────
@app.route('/index.html')
def serve_index():
    return send_from_directory(BASE_DIR, 'index.html')

@app.route('/assets/<path:filename>')
def serve_assets(filename):
    return send_from_directory(os.path.join(BASE_DIR, 'assets'), filename)

@app.route('/static/<path:filename>')
def serve_static(filename):
    return send_from_directory(os.path.join(BASE_DIR, 'static'), filename)


# ─────────────────────────────────────────────────────────────────
#  REDDIT
# ─────────────────────────────────────────────────────────────────
class RedditScraper:

    @staticmethod
    def normalize_url(url):
        if 'redd.it' in url:
            try:
                req = Request(url.split('?')[0], headers=STEALTH_HEADERS)
                with urlopen(req, timeout=10) as resp:
                    url = resp.url
            except Exception:
                pass
        url = url.split('?')[0].rstrip('/')
        if not url.endswith('.json'):
            url += '.json'
        return url

    @staticmethod
    def extract(url):
        json_url = RedditScraper.normalize_url(url)
        raw  = fetch_with_retry(json_url, STEALTH_HEADERS)
        data = json.loads(raw)
        post = data[0]['data']['children'][0]['data']
        title = post.get('title', 'Reddit Media')

        thumbnail = ''
        previews = post.get('preview', {}).get('images', [])
        if previews:
            thumbnail = previews[0].get('source', {}).get('url', '').replace('&amp;', '&')
        if not thumbnail or thumbnail in ('self', 'default', 'nsfw', 'spoiler'):
            t = post.get('thumbnail', '')
            if t.startswith('http'):
                thumbnail = t

        if post.get('is_video'):
            rv = post.get('media', {}).get('reddit_video', {})
            video_url = rv.get('fallback_url', '')
            if not video_url:
                raise Exception("Could not locate Reddit video stream URL.")
            audio_url = re.sub(r'/[^/]+\.mp4', '/DASH_AUDIO_128.mp4', video_url)
            if audio_url == video_url:
                audio_url = re.sub(r'/[^/]+$', '/DASH_audio.mp4', video_url)
            return dict(success=True, type='reddit_video', content_type='video',
                        title=title, thumbnail=thumbnail,
                        video_url=video_url, audio_url=audio_url)

        if post.get('is_gallery'):
            gd = post.get('gallery_data', {})
            mm = post.get('media_metadata', {})
            images = []
            for item in gd.get('items', []):
                meta = mm.get(item.get('media_id', ''), {})
                if meta.get('status') == 'valid':
                    u = meta.get('s', {}).get('u', '').replace('&amp;', '&')
                    if u:
                        images.append(u)
            if images:
                return dict(success=True, type='image', content_type='image',
                            title=title, thumbnail=thumbnail or images[0],
                            image_url=images[0], gallery_count=len(images))

        direct = post.get('url_overridden_by_dest', '')
        img_exts = ('.jpg', '.jpeg', '.png', '.gif', '.webp')
        if direct and any(direct.lower().endswith(e) for e in img_exts):
            return dict(success=True, type='image', content_type='image',
                        title=title, thumbnail=thumbnail or direct, image_url=direct)

        if previews:
            return dict(success=True, type='image', content_type='image',
                        title=title, thumbnail=thumbnail,
                        image_url=previews[0]['source']['url'].replace('&amp;', '&'))

        raise Exception("No downloadable media found in this Reddit post.")

    @staticmethod
    def download_and_merge(video_url, audio_url, progress_callback=None):
        uid = uuid.uuid4().hex[:10]
        vpath = os.path.join(TMP_DIR, f'rv_{uid}.mp4')
        apath = os.path.join(TMP_DIR, f'ra_{uid}.mp4')
        opath = os.path.join(TMP_DIR, f'reddit_{uid}.mp4')
        hdrs  = dict(STEALTH_HEADERS, Referer='https://www.reddit.com/')
        try:
            if progress_callback:
                progress_callback(dict(status='downloading', percent=10, msg='Downloading video stream...'))
            with open(vpath, 'wb') as f:
                f.write(fetch_with_retry(video_url, hdrs))

            if progress_callback:
                progress_callback(dict(status='downloading', percent=40, msg='Downloading audio stream...'))
            has_audio = False
            try:
                with open(apath, 'wb') as f:
                    f.write(fetch_with_retry(audio_url, hdrs))
                has_audio = True
            except Exception:
                pass

            if progress_callback:
                progress_callback(dict(status='processing', percent=75, msg='Merging streams with FFmpeg...'))
            ffmpeg = get_ffmpeg_path()
            if has_audio and ffmpeg:
                subprocess.run([ffmpeg, '-y', '-i', vpath, '-i', apath,
                                '-c:v', 'copy', '-c:a', 'aac', '-strict', 'experimental', opath],
                               capture_output=True, timeout=180)
            else:
                shutil.copy2(vpath, opath)

            if progress_callback:
                progress_callback(dict(status='completed', percent=100,
                                       msg='Done!', filename=os.path.basename(opath)))
            return opath
        finally:
            for p in (vpath, apath):
                if os.path.exists(p):
                    try:
                        os.remove(p)
                    except OSError:
                        pass


# ─────────────────────────────────────────────────────────────────
#  YT-DLP
# ─────────────────────────────────────────────────────────────────
class YtdlpHandler:

    @staticmethod
    def base_opts(progress_hook=None):
        opts = {
            'quiet': True,
            'no_warnings': True,
            'nocheckcertificate': True,
            'http_headers': {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
                              'AppleWebKit/537.36 (KHTML, like Gecko) '
                              'Chrome/126.0.0.0 Safari/537.36',
                'Accept-Language': 'en-US,en;q=0.9',
            },
            'sleep_interval': 1,
            'max_sleep_interval': 4,
            'retries': 5,
            'fragment_retries': 10,
            'windowsfilenames': True,
            'nopart': True,
            # YouTube needs a JavaScript runtime. Only Deno is enabled by default;
            # this also lets yt-dlp use an installed Node (22 or newer).
            'js_runtimes': {'deno': {}, 'node': {}},
        }
        ffmpeg = get_ffmpeg_path()
        if ffmpeg:
            opts['downloader'] = {'m3u8': 'ffmpeg'}
            if not shutil.which('ffmpeg'):
                # The bundled binary is not on PATH, so yt-dlp must be told where it is.
                # The context variable covers yt-dlp's availability checks that do not
                # read these options.
                opts['ffmpeg_location'] = ffmpeg
                FFmpegPostProcessor._ffmpeg_location.set(ffmpeg)
        if progress_hook:
            opts['progress_hooks'] = [progress_hook]
        if os.path.isfile(COOKIES_FILE):
            opts['cookiefile'] = COOKIES_FILE
        return opts

    @staticmethod
    def _detect_content_type(info):
        formats = info.get('formats', [])
        if not formats:
            return 'image'
        has_video = any(f.get('vcodec') and f['vcodec'] != 'none' for f in formats)
        return 'video' if has_video else 'image'

    @staticmethod
    def _get_image_url(info):
        direct = info.get('url', '')
        if direct and direct.startswith('http'):
            return direct
        formats = info.get('formats', [])
        if formats:
            return formats[-1].get('url', '')
        thumbs = info.get('thumbnails', [])
        if thumbs:
            return thumbs[-1].get('url', '')
        return ''

    @staticmethod
    def extract(url):
        with yt_dlp.YoutubeDL(YtdlpHandler.base_opts()) as ydl:
            info = ydl.extract_info(url, download=False)
            if 'entries' in info:
                info = info['entries'][0]
            content_type = YtdlpHandler._detect_content_type(info)
            image_url = ''
            if content_type == 'image':
                image_url = YtdlpHandler._get_image_url(info)
            return dict(
                success=True,
                title=info.get('title', 'Media'),
                thumbnail=info.get('thumbnail', '') or image_url,
                content_type=content_type,
                image_url=image_url
            )

    @staticmethod
    def download(url, content_type='video', progress_hook=None):
        if content_type == 'image':
            return YtdlpHandler._download_image(url, progress_hook)
        else:
            return YtdlpHandler._download_video(url, progress_hook)

    @staticmethod
    def _download_image(url, progress_hook=None):
        with yt_dlp.YoutubeDL(YtdlpHandler.base_opts()) as ydl:
            info = ydl.extract_info(url, download=False)
            if 'entries' in info:
                info = info['entries'][0]
        image_url = YtdlpHandler._get_image_url(info)
        if not image_url:
            raise Exception("Could not find image URL from this link.")
        if progress_hook:
            progress_hook({'status': 'downloading', 'downloaded_bytes': 0,
                           'total_bytes': 1, 'total_bytes_estimate': 1})
        img_data = fetch_with_retry(image_url, STEALTH_HEADERS)
        url_clean = image_url.lower().split('?')[0]
        ext = '.jpg'
        for e in ['.png', '.gif', '.webp', '.jpeg']:
            if url_clean.endswith(e):
                ext = e
                break
        content_id = info.get('id', uuid.uuid4().hex[:8])
        uid = uuid.uuid4().hex[:8]
        fn = f'flashdl_{uid}_{content_id}{ext}'
        filepath = os.path.join(TMP_DIR, fn)
        with open(filepath, 'wb') as f:
            f.write(img_data)
        if progress_hook:
            progress_hook({'status': 'finished'})
        return fn

    @staticmethod
    def _download_video(url, progress_hook=None):
        opts = YtdlpHandler.base_opts(progress_hook)
        uid = uuid.uuid4().hex[:8]
        opts.update({
            'outtmpl': os.path.join(TMP_DIR, f'flashdl_{uid}_%(id)s.%(ext)s'),
            'format': 'bestvideo[protocol^=http]+bestaudio[protocol^=http]/bestvideo+bestaudio/best',
            'format_sort': ['res', 'ext:mp4:m4a', '+proto:https', 'codec:h264:m4a'],
            'merge_output_format': 'mp4',
        })
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=True)
            fname = ydl.prepare_filename(info)
            base_no_ext = os.path.splitext(fname)[0]
            # When yt-dlp merges into MP4, extension changes to .mp4
            for candidate in (base_no_ext + '.mp4', fname):
                if os.path.exists(candidate) and os.path.getsize(candidate) > 0:
                    return os.path.basename(candidate)
            # Scan TMP_DIR for matching unique prefix
            prefix = f'flashdl_{uid}_'
            for f in os.listdir(TMP_DIR):
                if f.startswith(prefix) and not f.endswith('.part'):
                    full_p = os.path.join(TMP_DIR, f)
                    if os.path.exists(full_p) and os.path.getsize(full_p) > 0:
                        return f
            return os.path.basename(fname)


# ─────────────────────────────────────────────────────────────────
#  ROUTES
# ─────────────────────────────────────────────────────────────────
@app.route('/')
def home():
    return f"FlashDL API. FFmpeg: {'OK' if is_ffmpeg_installed() else 'MISSING'}"


@app.route('/extract', methods=['POST'])
@limiter.limit("10/minute")
def extract_info():
    url = (request.json or {}).get('url')
    if not url:
        return jsonify(success=False, error='No URL provided'), 400

    blocked = check_blocked(url)
    if blocked:
        return blocked

    platform = detect_platform(url)

    try:
        if platform == 'reddit':
            try:
                result = RedditScraper.extract(url)
            except Exception:
                # Reddit's own JSON API can be IP-blocked independently of yt-dlp's extractor.
                result = YtdlpHandler.extract(url)
        else:
            result = YtdlpHandler.extract(url)
        result['platform'] = platform
        if platform in UNSTABLE_PLATFORMS:
            result['platform_warning'] = (
                f"{platform.capitalize()} extraction is experimental. Some posts may fail."
            )
        return jsonify(result)
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify(success=False, error=get_friendly_error(str(e), platform), platform=platform), 500


@app.route('/stream-download')
@limiter.limit("10/minute")
def stream_download():
    url = request.args.get('url')
    if not url:
        return 'No URL', 400

    blocked = check_blocked(url)
    if blocked:
        return blocked

    plat = detect_platform(url)

    def event_generator():
        q = queue.Queue()
        def emit(d): q.put(d)

        def ytdlp_download():
            extract_result = YtdlpHandler.extract(url)
            content_type = extract_result.get('content_type', 'video')

            def hook(d):
                if d['status'] == 'downloading':
                    t = d.get('total_bytes') or d.get('total_bytes_estimate') or 0
                    dl = d.get('downloaded_bytes', 0)
                    pct = round(dl / t * 100, 1) if t else 0
                    emit(dict(status='downloading', percent=pct, msg='Downloading...'))
                elif d['status'] == 'finished':
                    emit(dict(status='processing', percent=95, msg='Processing...'))

            fn = YtdlpHandler.download(url, content_type, hook)
            emit(dict(status='completed', percent=100, msg='Done!', filename=fn))

        def worker():
            try:
                if plat == 'reddit':
                    try:
                        info = RedditScraper.extract(url)
                    except Exception:
                        ytdlp_download()
                        return
                    if info.get('type') == 'reddit_video':
                        RedditScraper.download_and_merge(
                            info['video_url'], info['audio_url'], progress_callback=emit)
                    else:
                        emit(dict(status='downloading', percent=30, msg='Downloading image...'))
                        img = fetch_with_retry(info['image_url'], STEALTH_HEADERS)
                        ext = '.jpg'
                        iu = info['image_url'].lower()
                        for e in ('.png', '.gif', '.webp'):
                            if e in iu: ext = e; break
                        fn = f'reddit_{uuid.uuid4().hex[:8]}{ext}'
                        with open(os.path.join(TMP_DIR, fn), 'wb') as f:
                            f.write(img)
                        emit(dict(status='completed', percent=100, msg='Done!', filename=fn))
                else:
                    ytdlp_download()
            except Exception as e:
                friendly = get_friendly_error(str(e), plat)
                emit(dict(status='error', error=friendly))

        threading.Thread(target=worker, daemon=True).start()
        while True:
            try:
                d = q.get(timeout=2.0)
                yield f"data: {json.dumps(d)}\n\n"
                if d.get('status') in ('completed', 'error'):
                    break
            except queue.Empty:
                yield ": ping\n\n"

    return Response(event_generator(), mimetype='text/event-stream',
                    headers={'Cache-Control': 'no-cache'})


@app.route('/download_media')
@limiter.limit("30/minute")
def download_media_file():
    fn = request.args.get('filename')
    if not fn:
        return 'No filename', 400
    fn = os.path.basename(fn)
    path = os.path.join(TMP_DIR, fn)
    if os.path.exists(path):
        return send_file(path, as_attachment=True)
    return 'File not found', 404


@app.route('/process_merge')
@limiter.limit("6/minute")
def process_merge():
    url = request.args.get('url')
    if not url:
        return 'No URL', 400

    blocked = check_blocked(url)
    if blocked:
        return blocked

    try:
        plat = detect_platform(url)
        if plat == 'reddit':
            try:
                info = RedditScraper.extract(url)
            except Exception:
                info = None
            if info is not None:
                if info.get('type') == 'reddit_video':
                    return send_file(
                        RedditScraper.download_and_merge(info['video_url'], info['audio_url']),
                        as_attachment=True)
                img = fetch_with_retry(info['image_url'], STEALTH_HEADERS)
                ext = '.jpg'
                iu = info['image_url'].lower()
                for e in ('.png', '.gif', '.webp'):
                    if e in iu: ext = e; break
                p = os.path.join(TMP_DIR, f'reddit_{uuid.uuid4().hex[:8]}{ext}')
                with open(p, 'wb') as f:
                    f.write(img)
                return send_file(p, as_attachment=True)
            # Reddit's own JSON API was blocked; fall through to yt-dlp's reddit extractor.

        extract_result = YtdlpHandler.extract(url)
        content_type = extract_result.get('content_type', 'video')
        fn = YtdlpHandler.download(url, content_type)
        filepath = os.path.join(TMP_DIR, fn)
        return send_file(filepath, as_attachment=True)
    except Exception as e:
        import traceback; traceback.print_exc()
        return get_friendly_error(str(e), detect_platform(url)), 500


if __name__ == '__main__':
    port = int(os.environ.get("PORT", 5000))
    app.run(host='0.0.0.0', port=port)