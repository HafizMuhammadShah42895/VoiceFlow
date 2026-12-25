# Recording cues

`start.wav` and `stop.wav` are original nonmusical UI sound effects created with
the Sound plugin for VoiceFlow Desk. They replace the older swept-tone pops.
Both are mono PCM16 at 48 kHz, with soft edges and a low-pass filter.

- Start: 240 ms, peak -20 dBFS.
- Stop: 200 ms, peak -23 dBFS.

Settings → App & Appearance → Soft recording sounds enables silent use.
The stop cue plays after microphone capture is stopped.

Keep these small WAV files bundled for offline use. Full generation sources are
kept outside the public app repository. `sound_gen.py` validates the shipped
assets without replacing them.
