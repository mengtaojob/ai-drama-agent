import unittest
import numpy as np
from PIL import Image
from quality import choose, inspect_clip
from continuity import grade
from direction import guide, sparkle, star_position


class ContinuityTests(unittest.TestCase):
    def setUp(self):
        self.im = Image.linear_gradient("L").resize((72,128)).convert("RGB")
        self.frames = guide(self.im,24,"up")

    def test_camera(self):
        self.assertEqual(len(self.frames),24)
        self.assertNotEqual(self.frames[0].tobytes(),self.frames[-1].tobytes())
        self.assertLess(star_position("launch",1)[1],star_position("launch",0)[1])
        self.assertNotEqual(self.im.tobytes(),sparkle(self.im,"sky",.5).tobytes())

    def test_scene(self):
        ref = self.im.point(lambda x:x*.7)
        frame = grade([self.im],ref)[0]
        self.assertLess(abs(np.asarray(frame).mean()-np.asarray(ref).mean()),
                        abs(np.asarray(self.im).mean()-np.asarray(ref).mean()))

    def test_freeze_and_flash(self):
        self.assertIn("静帧",inspect_clip([self.im]*24)["issues"])
        self.frames[10]=Image.new("RGB",self.im.size,"white")
        issues=inspect_clip(self.frames)["issues"]
        self.assertIn("亮度闪烁",issues)
        self.assertIn("画面跳变",issues)

    def test_stabilize(self):
        from continuity import stabilize
        pulsing = [f.point(lambda x:x+i%2*10) for i,f in enumerate(self.frames)]
        after = inspect_clip(stabilize(pulsing))
        self.assertLess(after["flicker"],inspect_clip(pulsing)["flicker"])
        self.assertGreater(after["motion"],.45)

    def test_ref(self):
        self.assertIn("偏离参考画面",inspect_clip(self.frames,Image.new("RGB",self.im.size))["issues"])

    def test_retry(self):
        def generate(seed):
            return {"quality":{"passed":seed!=0,"issues":["静帧"] if seed==0 else []}}
        self.assertEqual(choose(generate,0,True)["actualSeed"],1009)
        self.assertEqual(choose(generate,0,False)["actualSeed"],0)
        with self.assertRaises(ValueError):
            choose(lambda _: generate(0),0,True)
        with self.assertRaisesRegex(RuntimeError,"OOM"):
            choose(lambda _: (_ for _ in ()).throw(RuntimeError("OOM")),0,True)


if __name__ == "__main__":
    unittest.main()
