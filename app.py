import sys
import os

# Prevent crash in --windowed mode on Windows where stdout/stderr are None
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w")

import hmac
import json
import secrets

from flask import Flask, render_template, jsonify, request
from dictation_agent import DictationAgent, safe_clipboard_set
from voiceflow_core import SingleInstance, SystemTray, APP_VERSION, is_newer_version
from voiceflow_core import local_ai

if getattr(sys, 'frozen', False):
    base_dir = sys._MEIPASS
else:
    base_dir = os.path.dirname(os.path.abspath(__file__))

HOST = '127.0.0.1'
PORT = 5000
# Browsers always send the port for a non-default port, so a DNS-rebinding page
# (Host: attacker.example:5000) can never match these.
ALLOWED_HOSTS = {f'{HOST}:{PORT}', f'localhost:{PORT}'}
# Per-launch secret embedded in the dashboard HTML. Other web pages cannot read
# that HTML (same-origin policy) and cannot attach a custom header to a
# cross-origin request without a CORS preflight, which this server never grants.
API_TOKEN = secrets.token_urlsafe(32)
TOKEN_HEADER = 'X-VoiceFlow-Token'
GITHUB_URL = "https://github.com/HafizMuhammadShah42895/VoiceFlow"
RELEASES_URL = f"{GITHUB_URL}/releases"
WEBSITE_URL = "https://hafizmuhammadshah42895.github.io/VoiceFlow/"
DEVELOPER_URL = "https://hafizmuhammadshah42895.github.io/hafizmuhammad.dev/"
# Lets a second launch ask the running copy to show its window (readable only by this user).
INSTANCE_FILE = os.path.join(os.path.expanduser('~'), '.voiceflow', 'instance.json')

app = Flask(
    __name__,
    template_folder=os.path.join(base_dir, 'templates'),
    static_folder=os.path.join(base_dir, 'static')
)
app.config['MAX_CONTENT_LENGTH'] = 1024 * 1024 * 1024  # 1 GiB local file limit

agent = DictationAgent()


@app.before_request
def protect_local_api():
    if request.host not in ALLOWED_HOSTS:
        return jsonify({'ok': False, 'error': 'Forbidden host'}), 403
    if request.path.startswith('/api/'):
        supplied = request.headers.get(TOKEN_HEADER, '')
        if not hmac.compare_digest(supplied, API_TOKEN):
            return jsonify({'ok': False, 'error': 'Missing or invalid API token'}), 403
    return None


@app.after_request
def disable_caching(response):
    # Pages carry the per-launch token; never let a stale copy be reused.
    response.headers['Cache-Control'] = 'no-store'
    return response


@app.route('/')
def index():
    return render_template(
        'index.html',
        app_version=APP_VERSION,
        api_token=API_TOKEN,
        help_url=f"{WEBSITE_URL}help.html",
        website_url=WEBSITE_URL,
        github_url=GITHUB_URL,
        developer_url=DEVELOPER_URL,
        ui_theme=getattr(agent, "ui_theme", "dark"),
        ui_accent=getattr(agent, "ui_accent", "violet"),
    )

@app.route('/mini')
def mini():
    return render_template(
        'mini.html',
        api_token=API_TOKEN,
        ui_theme=getattr(agent, "ui_theme", "dark"),
        ui_accent=getattr(agent, "ui_accent", "violet"),
    )

@app.route('/api/status')
def get_status():
    return jsonify(agent.get_config())

@app.route('/api/config', methods=['POST'])
def set_config():
    data = request.get_json(silent=True)
    try:
        agent.update_config(data)
    except ValueError as e:
        return jsonify({'ok': False, 'error': str(e)}), 400
    except Exception as e:
        return jsonify({'ok': False, 'error': str(e)}), 500
    return jsonify({'ok': True, 'hotkey': list(agent.hotkey)})

def _local_ai_from_request():
    """The local AI settings typed in the form (not saved yet), falling back to the saved ones."""
    data = request.get_json(silent=True) or {}
    provider = data.get('provider') if data.get('provider') in local_ai.PROVIDERS else agent.local_ai_provider
    url = data.get('url', agent.local_ai_url)
    model = data.get('model', agent.local_ai_model)
    api_key = data.get('api_key') or agent.local_ai_api_key
    if not all(isinstance(value, str) for value in (url, model, api_key)):
        raise ValueError('Invalid local AI settings')
    return local_ai.LocalAIConfig(provider=provider, url=url.strip(), model=model.strip(), api_key=api_key.strip())

@app.route('/api/local_ai/models', methods=['POST'])
def local_ai_models():
    """Models installed in the user's local AI program (for the model list in Settings)."""
    try:
        config = _local_ai_from_request()
        return jsonify({'ok': True, 'models': local_ai.list_models(config), 'url': config.base_url})
    except ValueError as e:
        return jsonify({'ok': False, 'error': str(e)}), 400
    except local_ai.LocalAIError as e:
        return jsonify({'ok': False, 'error': e.message})

@app.route('/api/local_ai/test', methods=['POST'])
def local_ai_test():
    """Send one tiny request to the local AI so the user knows it works."""
    import time
    try:
        config = _local_ai_from_request()
        started = time.monotonic()
        reply = local_ai.chat(config, 'Reply with the single word OK.', 'Say OK.', 0.0, timeout=90)
        return jsonify({'ok': True, 'reply': reply[:200], 'seconds': round(time.monotonic() - started, 1)})
    except ValueError as e:
        return jsonify({'ok': False, 'error': str(e)}), 400
    except local_ai.LocalAIError as e:
        return jsonify({'ok': False, 'error': e.message})

@app.route('/api/check_update')
def check_update():
    try:
        import urllib.request
        import json
        req = urllib.request.Request(
            "https://api.github.com/repos/HafizMuhammadShah42895/VoiceFlow/releases/latest",
            headers={"User-Agent": "VoiceFlow-Desktop"}
        )
        with urllib.request.urlopen(req, timeout=3) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        latest_tag = data.get("tag_name", "").lstrip("v")
        return jsonify({
            "ok": True,
            "update_available": is_newer_version(latest_tag, APP_VERSION),
            "latest_version": latest_tag,
            "current_version": APP_VERSION,
            "release_url": data.get("html_url", RELEASES_URL)
        })
    except Exception as e:
        return jsonify({"ok": False, "error": str(e), "update_available": False, "current_version": APP_VERSION})

@app.route('/api/transcribe_file', methods=['POST'])
def transcribe_file_api():
    if 'file' not in request.files:
        return jsonify({'ok': False, 'error': 'No file part'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'ok': False, 'error': 'No selected file'}), 400
    if file:
        import tempfile
        extension = os.path.splitext(file.filename)[1].lower()
        if not extension or len(extension) > 10 or not extension[1:].isalnum():
            extension = '.audio'
        descriptor, filepath = tempfile.mkstemp(prefix='voiceflow-upload-', suffix=extension)
        os.close(descriptor)
        try:
            file.save(filepath)
            text = agent.transcribe_file(filepath)
        finally:
            try:
                os.remove(filepath)
            except OSError:
                pass

        if text:
            return jsonify({'ok': True, 'text': text})
        else:
            return jsonify({'ok': False, 'error': agent.transcriber.last_error or 'Transcription failed'}), 500

@app.route('/api/analytics', methods=['GET'])
def get_analytics():
    return jsonify(agent.get_analytics())

@app.route('/api/insights', methods=['GET'])
def get_insights():
    return jsonify(agent.get_insights())

@app.route('/api/history', methods=['GET', 'DELETE'])
def get_history():
    try:
        if request.method == 'DELETE':
            return jsonify({'ok': True, 'deleted': agent.clear_history()})
        limit = request.args.get('limit', 100, type=int)
        offset = request.args.get('offset', 0, type=int)
        query = request.args.get('q', '', type=str)
        return jsonify({'ok': True, 'items': agent.get_history(limit, offset, query)})
    except Exception as e:
        return jsonify({'ok': False, 'error': str(e)}), 500

@app.route('/api/history/<job_id>', methods=['GET', 'DELETE'])
def history_item(job_id):
    if request.method == 'DELETE':
        try:
            if agent.delete_history_item(job_id):
                return jsonify({'ok': True})
            return jsonify({'ok': False, 'error': 'History item not found'}), 404
        except Exception as e:
            return jsonify({'ok': False, 'error': str(e)}), 500

    item = agent.get_history_item(job_id)
    if not item:
        return jsonify({'ok': False, 'error': 'History item not found'}), 404
    return jsonify({'ok': True, 'item': item})

@app.route('/api/history/<job_id>/copy', methods=['POST'])
def copy_history_item(job_id):
    if agent.copy_history_item(job_id):
        return jsonify({'ok': True})
    return jsonify({'ok': False, 'error': 'No transcript text was available to copy'}), 404

@app.route('/api/history/<job_id>/paste', methods=['POST'])
def paste_history_item(job_id):
    if agent.paste_history_item(job_id):
        return jsonify({'ok': True})
    return jsonify({'ok': False, 'error': 'VoiceFlow could not paste this transcript'}), 409

@app.route('/api/history/<job_id>/retry', methods=['POST'])
def retry_history_item(job_id):
    item = agent.retry_history_item(job_id)
    if item:
        return jsonify({'ok': item.get('status') == 'completed', 'item': item})
    return jsonify({'ok': False, 'error': 'No recoverable audio is available for this transcript'}), 409

@app.route('/api/history/<job_id>/correct', methods=['POST'])
def correct_history_item(job_id):
    data = request.get_json(silent=True) or {}
    try:
        result = agent.correct_history_item(job_id, data.get('text'))
    except ValueError as e:
        return jsonify({'ok': False, 'error': str(e)}), 400
    if not result:
        return jsonify({'ok': False, 'error': 'History item not found'}), 404
    return jsonify({'ok': True, **result})

@app.route('/api/replacements', methods=['POST'])
def add_replacement():
    data = request.get_json(silent=True) or {}
    try:
        added = agent.add_replacement(data.get('spoken'), data.get('replacement'))
    except ValueError as e:
        return jsonify({'ok': False, 'error': str(e)}), 400
    return jsonify({'ok': True, 'added': added, 'text_replacements': agent.text_replacements})

@app.route('/api/apps')
def open_apps():
    return jsonify({'ok': True, 'apps': agent.list_open_apps()})

@app.route('/api/show', methods=['POST'])
def show_window():
    show = app.config.get('SHOW_WINDOW')
    if not show:
        return jsonify({'ok': False, 'error': 'No window to show'}), 409
    show()
    return jsonify({'ok': True})

@app.route('/api/history/latest/copy', methods=['POST'])
def copy_latest_history_item():
    if agent.copy_history_item():
        return jsonify({'ok': True})
    return jsonify({'ok': False, 'error': 'There is no transcript to copy yet'}), 404

@app.route('/api/history/latest/paste', methods=['POST'])
def paste_latest_history_item():
    if agent.paste_history_item():
        return jsonify({'ok': True})
    return jsonify({'ok': False, 'error': 'There is no transcript to paste yet'}), 404


def write_instance_file():
    os.makedirs(os.path.dirname(INSTANCE_FILE), exist_ok=True)
    descriptor = os.open(INSTANCE_FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(descriptor, 'w', encoding='utf-8') as f:
        json.dump({'port': PORT, 'token': API_TOKEN, 'pid': os.getpid()}, f)


def remove_instance_file():
    try:
        with open(INSTANCE_FILE, encoding='utf-8') as f:
            if json.load(f).get('pid') != os.getpid():
                return
        os.remove(INSTANCE_FILE)
    except (OSError, ValueError):
        pass


def show_running_instance():
    """Ask the already-running VoiceFlow to show its window. Returns True on success."""
    import urllib.request
    try:
        with open(INSTANCE_FILE, encoding='utf-8') as f:
            info = json.load(f)
        req = urllib.request.Request(
            f"http://{HOST}:{int(info['port'])}/api/show",
            data=b'{}',
            method='POST',
            headers={TOKEN_HEADER: str(info['token']), 'Content-Type': 'application/json'},
        )
        with urllib.request.urlopen(req, timeout=2) as resp:
            return resp.status == 200
    except Exception:
        return False


def install_linux_desktop_entry():
    """Create/refresh the application-menu shortcut on Linux desktops."""
    import shutil
    # The Debian package owns its launcher; avoid a duplicate per-user entry.
    if (getattr(sys, 'frozen', False)
            and os.path.realpath(sys.executable) == '/opt/voiceflow/VoiceFlow'
            and os.path.isfile('/usr/share/applications/voiceflow.desktop')):
        return
    apps_dir = os.path.expanduser('~/.local/share/applications')
    icons_dir = os.path.expanduser('~/.local/share/icons')
    os.makedirs(apps_dir, exist_ok=True)
    os.makedirs(icons_dir, exist_ok=True)

    desktop_file = os.path.join(apps_dir, 'VoiceFlow.desktop')
    icon_dest = os.path.join(icons_dir, 'voiceflow_icon.png')

    icon_src = os.path.join(base_dir, 'static', 'img', 'logo_final.png')
    if os.path.exists(icon_src):
        shutil.copy2(icon_src, icon_dest)

    if getattr(sys, 'frozen', False):
        exec_line = f'"{os.path.abspath(sys.executable)}"'
    else:
        # Each argument is quoted separately; quoting both together makes the
        # launcher look for a single executable named "python app.py".
        exec_line = f'"{sys.executable}" "{os.path.abspath(sys.argv[0])}"'

    content = f"""[Desktop Entry]
Type=Application
Name=VoiceFlow
Comment=AI Dictation Everywhere
Exec={exec_line}
Icon={icon_dest}
Terminal=false
Categories=Utility;
"""
    with open(desktop_file, 'w') as f:
        f.write(content)


if __name__ == '__main__':
    import threading
    import multiprocessing
    import webview

    multiprocessing.freeze_support()

    # Phase 1: Single Instance Mutex Protection
    single_instance = SingleInstance("VoiceFlow_SingleInstance_Mutex")
    if single_instance.is_running:
        print("[VoiceFlow] Another instance is already running. Bringing it to focus.")
        if not show_running_instance():
            single_instance.focus_existing_window("VoiceFlow Dashboard")
        sys.exit(0)

    agent.start()

    def run_flask():
        app.run(debug=False, host=HOST, port=PORT, use_reloader=False)

    # Start Flask server in a background thread
    t = threading.Thread(target=run_flask, daemon=True)
    t.start()
    try:
        write_instance_file()
    except OSError as e:
        print(f"Could not write instance file: {e}")

    base_url = f'http://{HOST}:{PORT}'

    class Api:
        def __init__(self):
            self._main_window = None
            self._mini_window = None

        def switch_to_mini(self):
            if self._main_window:
                self._main_window.hide()
            if not self._mini_window:
                self._mini_window = webview.create_window(
                    'VoiceFlow Mini',
                    f'{base_url}/mini',
                    width=220,
                    height=120,
                    frameless=True,
                    on_top=True,
                    easy_drag=True,
                    text_select=True,
                    js_api=self
                )
            else:
                self._mini_window.show()

        def switch_to_main(self):
            if self._mini_window:
                self._mini_window.hide()
            if self._main_window:
                self._main_window.show()

        def copy_text(self, text):
            """Reliable clipboard fallback for the embedded browser UI."""
            if not isinstance(text, str):
                return False
            return safe_clipboard_set(text)

        def copy_last_transcript(self):
            return agent.copy_history_item()

        def paste_last_transcript(self):
            return agent.paste_history_item()

        def quit_app(self):
            quit_voiceflow()

    api = Api()

    main_window = webview.create_window(
        'VoiceFlow Dashboard',
        base_url,
        width=600,
        height=750,
        min_size=(600, 750),
        text_select=True,
        js_api=api
    )
    api._main_window = main_window

    is_quitting = False

    def quit_voiceflow():
        global is_quitting
        is_quitting = True
        try:
            tray.stop()
        except Exception:
            pass
        try:
            agent.stop()
        except Exception:
            pass
        remove_instance_file()
        try:
            single_instance.release()
        except Exception:
            pass
        try:
            main_window.destroy()
        except Exception:
            pass
        os._exit(0)

    def on_closing():
        if not is_quitting:
            if sys.platform == 'win32':
                # Keep running in the system tray.
                main_window.hide()
            else:
                # Many Linux desktops (e.g. GNOME) show no tray icons, so a hidden
                # window could never be reopened; minimize to the dock instead.
                main_window.minimize()
            return False
        return True

    def on_closed():
        quit_voiceflow()

    main_window.events.closing += on_closing
    main_window.events.closed += on_closed

    # Phase 3: System Tray
    def open_dashboard():
        if main_window:
            main_window.show()
            main_window.restore()

    app.config['SHOW_WINDOW'] = open_dashboard

    def check_for_updates():
        open_dashboard()
        try:
            main_window.evaluate_js('window.checkAppUpdates && window.checkAppUpdates(true)')
        except Exception as e:
            print(f"Could not start update check: {e}")

    tray = SystemTray(
        on_open_dashboard=open_dashboard,
        on_toggle_pause=agent.toggle_pause,
        on_copy_last=agent.copy_history_item,
        on_paste_last=agent.paste_history_item,
        on_undo_voice_edit=agent.undo_last_voice_edit,
        on_check_updates=check_for_updates,
        on_quit=quit_voiceflow,
        is_paused_fn=lambda: agent.is_paused,
    )
    tray.start()

    if sys.platform.startswith('linux'):
        # Wayland/permission problems are shown in the dashboard (agent.platform_issues).
        try:
            install_linux_desktop_entry()
        except Exception as e:
            print(f"Failed to create Linux app shortcut: {e}")
        if agent.run_at_startup:
            # Rewrite the autostart entry so it follows the binary if it was moved.
            agent.set_startup(True)

    # Start the webview application
    icon_name = 'logo_icon.ico' if sys.platform == 'win32' else 'logo_final.png'
    icon_path = os.path.join(base_dir, 'static', 'img', icon_name)
    webview.start(icon=icon_path)

    # Fallback cleanup
    quit_voiceflow()
