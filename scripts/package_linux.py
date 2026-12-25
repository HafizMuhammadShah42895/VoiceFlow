"""Package the native Linux executable for Ubuntu/Debian, without running as root."""
from __future__ import annotations

import argparse
from pathlib import Path
import re
import runpy
import shutil
import struct
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
ARCHITECTURES = {62: "amd64", 183: "arm64"}

# Python, Qt, PortAudio and Whisper are included by PyInstaller. These are
# desktop/runtime libraries, not a compiler or a source-development environment.
DEPENDENCIES = (
    "libstdc++6", "libglib2.0-0 | libglib2.0-0t64",
    "libnss3", "libdbus-1-3", "libx11-6", "libx11-xcb1", "libxcb1",
    "libxcb-icccm4", "libxcb-image0", "libxcb-keysyms1", "libxcb-render-util0",
    "libxcb-xinerama0", "libxcb-xkb1", "libxkbcommon-x11-0", "libxext6",
    "libxrender1", "libxi6", "libxfixes3", "libxrandr2", "libxcursor1",
    "libxcomposite1", "libxdamage1", "libxtst6", "libegl1", "libgl1",
    "libfontconfig1", "libfreetype6", "libasound2 | libasound2t64", "libpulse0",
    "xclip",
)


def binary_architecture(binary: Path) -> str:
    with binary.open("rb") as stream:
        header = stream.read(20)
    if len(header) < 20 or header[:6] != b"\x7fELF\x02\x01":
        raise ValueError("Expected a 64-bit little-endian Linux executable")
    machine = struct.unpack_from("<H", header, 18)[0]
    if machine not in ARCHITECTURES:
        raise ValueError(f"Unsupported ELF architecture: {machine}")
    return ARCHITECTURES[machine]


def minimum_glibc(binary: Path) -> str:
    """Do not label a newer-host build as compatible with an older distribution."""
    from PyInstaller.archive.readers import CArchiveReader

    versions = {(2, 35)}  # Oldest supported native CI build host: Ubuntu 22.04.

    def inspect(path: Path) -> None:
        result = subprocess.run(
            ["readelf", "--version-info", str(path)], check=True,
            capture_output=True, text=True,
        )
        versions.update(tuple(map(int, value.split('.'))) for value in re.findall(r"\bGLIBC_(\d+(?:\.\d+)+)", result.stdout))

    inspect(binary)
    archive = CArchiveReader(str(binary))
    with tempfile.TemporaryDirectory(prefix="voiceflow-abi-") as temporary:
        library = Path(temporary) / "library.so"
        for name in archive.toc:
            if '.so' not in name:
                continue
            content = archive.extract(name)
            if not content or not content.startswith(b"\x7fELF"):
                continue
            library.write_bytes(content)
            inspect(library)
    return '.'.join(map(str, max(versions)))


def package(binary: Path, output: Path | None = None) -> Path:
    architecture = binary_architecture(binary)
    glibc = minimum_glibc(binary)
    version = runpy.run_path(str(ROOT / "voiceflow_core/version.py"))["APP_VERSION"]
    output = (output or ROOT / "dist" / f"VoiceFlow_Linux_{architecture}.deb").resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="voiceflow-deb-") as temporary:
        stage = Path(temporary)
        stage.chmod(0o755)

        def copy(source: Path, destination: str, mode: int = 0o644) -> None:
            target = stage / destination
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
            target.chmod(mode)

        copy(binary, "opt/voiceflow/VoiceFlow", 0o755)
        copy(ROOT / "static/img/logo_transparent.png", "usr/share/pixmaps/voiceflow.png")
        copy(ROOT / "LICENSE", "usr/share/doc/voiceflow/copyright")
        copy(ROOT / "THIRD_PARTY_NOTICES.md", "usr/share/doc/voiceflow/THIRD_PARTY_NOTICES.md")
        desktop = stage / "usr/share/applications/voiceflow.desktop"
        desktop.parent.mkdir(parents=True, exist_ok=True)
        # Load the pure metadata helper without importing GUI/audio services via
        # voiceflow_core.__init__ on a headless packaging runner.
        metadata = runpy.run_path(str(ROOT / "voiceflow_core/linux_desktop.py"))
        desktop.write_text(metadata['desktop_entry_content'](['/opt/voiceflow/VoiceFlow'], 'voiceflow'), encoding="utf-8")
        desktop.chmod(0o644)
        installed_size = sum(p.stat().st_size for p in stage.rglob("*") if p.is_file())
        control = stage / "DEBIAN/control"
        control.parent.mkdir()
        control.write_text(
            f"Package: voiceflow\nVersion: {version}\nArchitecture: {architecture}\n"
            "Maintainer: Hafiz Muhammad <hafiz.muhammad.dev1@gmail.com>\n"
            "Section: utils\nPriority: optional\n"
            f"Installed-Size: {(installed_size + 1023) // 1024}\n"
            f"Depends: libc6 (>= {glibc}), {', '.join(DEPENDENCIES)}\n"
            "Recommends: wl-clipboard, pulseaudio-utils | pipewire-bin | alsa-utils\n"
            "Homepage: https://hafizmuhammadshah42895.github.io/VoiceFlow/\n"
            "Description: VoiceFlow Desk - free speech dictation and AI writing\n"
            " Use local speech recognition or your own Groq key.\n"
            " Wayland keyboard access is an optional, explicit user setup step.\n",
            encoding="utf-8",
        )
        control.chmod(0o644)
        # No maintainer scripts: installing this package never grants access to
        # keyboard devices, changes groups or starts a GUI as administrator.
        for directory in stage.rglob("*"):
            if directory.is_dir():
                directory.chmod(0o755)
        subprocess.run(
            ["dpkg-deb", "--build", "--root-owner-group", "--uniform-compression", "-Zxz", "-z1", str(stage), str(output)],
            check=True,
        )
    return output


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binary", type=Path, default=ROOT / "dist/VoiceFlow")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    print(package(args.binary.resolve(), args.output))


if __name__ == "__main__":
    main()
