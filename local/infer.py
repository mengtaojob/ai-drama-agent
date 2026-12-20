"""One local job, dispatched by the studio. No remote inference or downloads."""

from image import load_image, keyframe, recast
from motion import load_motion, video
from pathlib import Path
import sys, json, time


def run(spec, folder):
    start = time.monotonic()
    mode = spec["mode"]
    prompt = spec["prompt"]
    seed = spec["seed"]
    base = load_image()
    if mode == "image":
        if spec.get("heroId"):
            recast(base, prompt, seed, folder, spec.get("method"), spec.get("framing"))
        else:
            keyframe(base, prompt, seed, folder)
        result = {"width": 384, "height": 672}
    else:
        reference = (folder / "keyframe.png") if mode == "i2v" else None
        steps = spec.get("steps", 4)
        pipe = load_motion(base, reference is not None, steps)
        result = video(pipe, prompt, seed, folder, reference, steps)
    result.update(spec, seconds=round(time.monotonic() - start, 2))
    (folder / "inference.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2)
    )


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    run(json.loads((folder / "request.json").read_text()), folder)
