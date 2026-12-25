# Third-party notices

VoiceFlow Desk is released under the MIT License (see `LICENSE`). The Windows and Linux
builds bundle the open-source packages below, each under its own license. Their source
code is available at the links shown.

Notes:
- **pynput** and **pystray** are LGPL-3.0. VoiceFlow Desk uses them unmodified, and its full
  source code is public, so you can replace them with your own versions.
- **certifi** is MPL-2.0 (unmodified).
- The Linux build also bundles **PyQt5 / PyQtWebEngine** (GPL-3.0) for its window. That is
  allowed because VoiceFlow Desk's source code is public under the MIT License, which is
  GPL-compatible.
- The Python interpreter itself is under the Python Software Foundation License.
- The Whisper speech model ("base", downloaded on first use) is MIT-licensed by OpenAI and
  converted by SYSTRAN for faster-whisper.

Regenerate this list after changing dependencies:

```bash
pip install pip-licenses
pip-licenses --from=mixed --format=markdown --with-urls --packages <the packages in requirements.txt and their dependencies>
```

| Name              | Version  | License                                       | URL                                                        |
|-------------------|----------|-----------------------------------------------|------------------------------------------------------------|
| Flask             | 3.0.3    | BSD License                                   | https://github.com/pallets/flask/                          |
| Jinja2            | 3.1.6    | BSD License                                   | https://github.com/pallets/jinja/                          |
| MarkupSafe        | 3.0.2    | BSD License                                   | https://github.com/pallets/markupsafe/                     |
| PyAudio           | 0.2.14   | MIT License                                   | https://people.csail.mit.edu/hubert/pyaudio/               |
| PyAutoGUI         | 0.9.54   | BSD License                                   | https://github.com/asweigart/pyautogui                     |
| Werkzeug          | 3.1.3    | BSD License                                   | https://werkzeug.palletsprojects.com/                      |
| anyio             | 4.9.0    | MIT License                                   | https://anyio.readthedocs.io/en/stable/versionhistory.html |
| av                | 15.0.0   | BSD-3-Clause                                  | https://pyav.basswood-io.com                               |
| blinker           | 1.9.0    | MIT License                                   | https://github.com/pallets-eco/blinker/                    |
| bottle            | 0.13.4   | MIT License                                   | http://bottlepy.org/                                       |
| certifi           | 2026.1.4 | Mozilla Public License 2.0 (MPL 2.0)          | https://github.com/certifi/python-certifi                  |
| click             | 8.1.8    | BSD License                                   | https://github.com/pallets/click/                          |
| ctranslate2       | 4.8.0    | MIT                                           | https://opennmt.net                                        |
| distro            | 1.9.0    | Apache Software License                       | https://github.com/python-distro/distro                    |
| faster-whisper    | 1.2.1    | MIT License                                   | https://github.com/SYSTRAN/faster-whisper                  |
| groq              | 0.11.0   | Apache-2.0                                    | https://github.com/groq/groq-python                        |
| h11               | 0.16.0   | MIT License                                   | https://github.com/python-hyper/h11                        |
| httpcore          | 1.0.9    | BSD-3-Clause                                  | https://www.encode.io/httpcore/                            |
| httpx             | 0.27.2   | BSD-3-Clause                                  | https://github.com/encode/httpx                            |
| huggingface_hub   | 0.36.2   | Apache Software License                       | https://github.com/huggingface/huggingface_hub             |
| idna              | 3.10     | BSD License                                   | https://github.com/kjd/idna                                |
| itsdangerous      | 2.2.0    | BSD License                                   | https://github.com/pallets/itsdangerous/                   |
| keyring           | 25.7.0   | MIT                                           | https://github.com/jaraco/keyring                          |
| numpy             | 1.26.4   | BSD License                                   | https://numpy.org                                          |
| onnxruntime       | 1.22.1   | MIT License                                   | https://onnxruntime.ai                                     |
| pillow            | 11.3.0   | MIT-CMU                                       | https://python-pillow.github.io                            |
| proxy_tools       | 0.1.0    | MIT License                                   | http://github.com/jtushman/proxy_tools                     |
| pydantic          | 2.9.2    | MIT                                           | https://github.com/pydantic/pydantic                       |
| pynput            | 1.8.2    | GNU Lesser General Public License v3 (LGPLv3) | https://github.com/moses-palmer/pynput                     |
| pyperclip         | 1.11.0   | BSD License                                   | https://github.com/asweigart/pyperclip                     |
| pystray           | 0.19.5   | GNU Lesser General Public License v3 (LGPLv3) | https://github.com/moses-palmer/pystray                    |
| pythonnet         | 3.1.0    | MIT                                           | https://pythonnet.github.io/                               |
| pywebview         | 6.2.1    | BSD License                                   | https://pywebview.flowrl.com/                              |
| sniffio           | 1.3.1    | Apache Software License; MIT License          | https://github.com/python-trio/sniffio                     |
| tokenizers        | 0.22.2   | Apache Software License                       | https://github.com/huggingface/tokenizers                  |
| typing_extensions | 4.15.0   | PSF-2.0                                       | https://github.com/python/typing_extensions                |
# Bundled interface font

The recording indicator includes Noto Sans Regular, copyright 2010, 2012–2020
Google Inc. and 2015–2020 Google LLC, under the SIL Open Font License 1.1.
The complete distribution notice and license are in
`static/fonts/NotoSans-LICENSE.txt`.
