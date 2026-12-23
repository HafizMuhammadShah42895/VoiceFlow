# Build on macOS with: python build.py
from pathlib import Path
import runpy
from PyInstaller.utils.hooks import collect_all, collect_data_files, collect_dynamic_libs

root = Path(SPECPATH).parent
version = runpy.run_path(str(root / 'voiceflow_core/version.py'))['APP_VERSION']
whisper_data, whisper_binaries, whisper_imports = collect_all('faster_whisper')

a = Analysis(
    [str(root / 'app.py')],
    pathex=[str(root)],
    binaries=whisper_binaries + collect_dynamic_libs('ctranslate2'),
    datas=whisper_data + collect_data_files('ctranslate2') + [
        (str(root / 'templates'), 'templates'),
        (str(root / 'static'), 'static'),
    ],
    hiddenimports=whisper_imports + [
        'tokenizers', 'groq', 'httpx', 'pyperclip', 'keyring.backends.macOS',
        'pynput.keyboard._darwin', 'pynput.mouse._darwin', 'pystray._darwin',
        'webview.platforms.cocoa', 'AppKit', 'Foundation', 'Quartz', 'PyObjCTools.AppHelper',
    ],
    excludes=[
        'torch', 'tensorflow', 'cv2', 'matplotlib', 'IPython', 'jedi', 'zmq',
        'pandas', 'scipy', 'numba', 'llvmlite', 'openpyxl', 'lxml', 'sqlalchemy',
        'transformers', 'timm', 'torchvision', 'h5py', 'soundfile', 'yt_dlp',
        'pydub', 'uvicorn', 'rich', 'dns',
    ],
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz, a.scripts, [], exclude_binaries=True, name='VoiceFlow',
    console=False, strip=False, upx=False,
)
coll = COLLECT(exe, a.binaries, a.datas, strip=False, upx=False, name='VoiceFlow')
app = BUNDLE(
    coll,
    name='VoiceFlow Desk.app',
    icon=str(root / 'static/img/voiceflow.icns'),
    bundle_identifier='io.github.hafizmuhammadshah42895.voiceflow',
    info_plist={
        'CFBundleName': 'VoiceFlow Desk',
        'CFBundleDisplayName': 'VoiceFlow Desk',
        'CFBundleShortVersionString': version,
        'CFBundleVersion': version,
        'NSHighResolutionCapable': True,
        'NSMicrophoneUsageDescription': 'VoiceFlow Desk records your voice when you start dictation.',
    },
)
