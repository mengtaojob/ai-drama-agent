"""Bounded per-channel grade calibrated once per shot, never per frame."""
from PIL import Image
import numpy as np


def palette(images):
    return np.stack([np.asarray(im.convert("RGB").resize((32, 56)), dtype=np.float32)
                     for im in images]).reshape(-1, 3)


def grade(images, scene=None, night=False):
    gain, offset = np.ones(3), np.zeros(3)
    if scene is not None:
        target, source = palette([scene]), palette(images)
        gain = np.clip((target.std(0) + 5) / (source.std(0) + 5), 0.85, 1.15)
        offset = np.clip(target.mean(0) - source.mean(0) * gain, -34, 34) * 0.75
    if night:
        gain *= [0.69, 0.79, 0.94]
        offset += [-4, 0, 8]
    table = np.rint(np.clip(np.arange(256)[:, None] * gain + offset, 0, 255))
    lut = table.T.astype('uint8').flatten().tolist()
    return [im.convert("RGB").point(lut) for im in images]


def apply_grade(images, folder, spec):
    path = folder / "scene.png"
    scene = Image.open(path).convert("RGB") if path.exists() else None
    return grade(images, scene, spec.get("night", False))


def stabilize(frames):
    """Remove fast global exposure pulses while retaining gradual changes."""
    brightness = np.array([np.asarray(f.convert("L"), dtype=np.float32).mean()
                           for f in frames])
    target = np.convolve(np.pad(brightness, 2, mode="edge"),
                         np.array([1, 2, 4, 2, 1])/10, mode="valid")
    correction = np.rint(np.clip(target - brightness, -8, 8)).astype(int)
    return [f.point(lambda x: x + int(change)) for f, change in zip(frames, correction)]
