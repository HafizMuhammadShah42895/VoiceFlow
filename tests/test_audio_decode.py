"""Exercise the installed decoder instead of mocking away dependency failures."""
import io
import math
import struct
import unittest
import wave

from faster_whisper.audio import decode_audio


class AudioDecodeTests(unittest.TestCase):
    def test_wav_file_decodes_and_resamples_with_installed_dependencies(self):
        samples = [int(6000 * math.sin(2 * math.pi * 440 * index / 8000)) for index in range(2000)]
        audio = io.BytesIO()
        with wave.open(audio, 'wb') as stream:
            stream.setnchannels(1)
            stream.setsampwidth(2)
            stream.setframerate(8000)
            stream.writeframes(struct.pack('<' + 'h' * len(samples), *samples))
        audio.seek(0)
        decoded = decode_audio(audio, sampling_rate=16000)
        self.assertEqual(decoded.dtype.name, 'float32')
        self.assertEqual(len(decoded), 4000)
        self.assertGreater(float(abs(decoded).max()), 0.1)
        self.assertLessEqual(float(abs(decoded).max()), 1.0)


if __name__ == '__main__':
    unittest.main()
