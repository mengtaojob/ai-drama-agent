import unittest
from pose import skeleton, render


class TestPose(unittest.TestCase):
    def test_track(self):
        for action in ("raise", "wave", "stride"):
            sequence = [skeleton(action,i/23) for i in range(24)]
            self.assertTrue(all(0<x<1 and 0<y<1 for pts in sequence for x,y in pts))
            self.assertEqual(len(sequence[0]),18)
            self.assertNotEqual(sequence[0],sequence[5])
            self.assertIsNotNone(render(action,0,(288,512)).getbbox())
        self.assertRaises(ValueError,skeleton,"cat",0)
