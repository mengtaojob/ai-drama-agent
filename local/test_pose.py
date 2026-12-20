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

    def test_phase_path(self):
        from pose_sequence import phase,mask_for
        for action in ("wave","stride","raise"):
            phases=[phase(action,i,24) for i in range(24)]
            self.assertEqual(phases[0],0)
            self.assertEqual(set(phases),set(range(6 if action=="stride" else 7)))
            mask=mask_for(action,(384,672))
            self.assertEqual(mask.getpixel((192,95)),0)
            self.assertGreater(mask.getbbox()[2],200)
