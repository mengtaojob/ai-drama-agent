import unittest
from vision import FIELDS, summarize


class ReviewTests(unittest.TestCase):
    def test_uncertainty(self):
        data = dict.fromkeys(FIELDS,"ok")
        data.update(reason="遮挡",anatomy="unknown",status="ok")
        self.assertEqual(summarize(data)["status"],"unknown")
        data.update(identity="risk")
        self.assertEqual(summarize(data)["status"],"risk")
        data.update(action="yes")
        self.assertRaises(ValueError,summarize,data)
        self.assertRaises(ValueError,summarize,{})
