import unittest
from PIL import Image
from motion import measure, check_image


class QualityTests(unittest.TestCase):
    def test_repeated_frames(self):
        with self.assertRaises(ValueError):
            measure([Image.new("L", (4, 4), 100)] * 24)

    def test_uniform_frame(self):
        with self.assertRaises(RuntimeError):
            check_image(Image.new("L", (4, 4), 0))

    def test_source_motion(self):
        frames = []
        for x in range(24):
            frame = Image.new("L", (32, 32))
            frame.paste(230, (x, 0, x + 4, 28))
            check_image(frame)
            frames.append(frame)
        self.assertEqual(measure(frames)["frames"], 24)


if __name__ == "__main__":
    unittest.main()
