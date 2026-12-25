"""Check bundled recording cues. Kept under the old script name for convenience."""
from array import array
from pathlib import Path
import wave

if __name__ == '__main__':
    for name in ('start', 'stop'):
        path = Path(__file__).resolve().parent / 'static' / 'sounds' / f'{name}.wav'
        with wave.open(str(path), 'rb') as stream:
            assert stream.getsampwidth() == 2 and stream.getnchannels() == 1, path
            duration = stream.getnframes() / stream.getframerate()
            samples = array('h', stream.readframes(stream.getnframes()))
        assert 0.1 <= duration <= 0.35, path
        assert 0 < max(map(abs, samples)) <= 4000, path
        assert samples[0] == samples[-1] == 0, path
        print(f'{name}: {duration:.2f}s, quiet PCM cue, faded edges')
