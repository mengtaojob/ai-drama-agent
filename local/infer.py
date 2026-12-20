"""One local job, dispatched by the studio. No remote inference or downloads."""

from image import load_image, keyframe, recast
from motion import load_motion, video
from pathlib import Path
from continuity import apply_grade
from PIL import Image
from quality import choose
import sys, json, time, os


def run(spec, folder, resume=None):
    start = time.monotonic() if resume is None else resume
    mode = spec["mode"]
    prompt = spec["prompt"]
    seed = spec["seed"]
    base = load_image()
    if mode == "image":
        scale = spec.get("adapterScale", .63)
        if spec.get("pose"):
            from pose import control_image
            control_image(base, prompt, seed, folder, spec["pose"], spec.get("poseScale", .85), scale)
        elif spec.get("heroId"):
            recast(base, prompt, seed, folder, spec.get("method"), spec.get("framing"), spec.get("redraw", 0.54), scale)
        else:
            keyframe(base, prompt, seed, folder)
        path = folder / "keyframe.png"
        if spec.get("sceneId") or spec.get("night"):
            apply_grade([Image.open(path)], folder, spec)[0].save(path)
        result = {"width": 384, "height": 672}
    else:
        reference = (folder / "keyframe.png") if mode == "i2v" else None
        if spec.get("pose") and mode == "t2v":
            from pose import control_image
            if resume is None:
                control_image(base, prompt, seed, folder, spec["pose"], spec.get("poseScale", .85), .63)
            reference = folder / "keyframe.png"
            spec["generatedGuide"] = True
        if resume is None and spec.get("pose") and (spec.get("multiPose") or mode == "t2v"):
            if spec.get("multiPose"):
                from pose_sequence import paint
                paint(base, Image.open(reference).convert("RGB"), spec, folder)
            # Replace the process so image-model Metal allocations cannot overlap the video pass.
            os.execv(sys.executable, [sys.executable, __file__, str(folder), str(start)])
        steps = spec.get("steps", 4)
        pipe = load_motion(base, reference is not None, steps, spec.get("pose"))
        result = choose(lambda candidate: video(pipe, prompt, candidate, folder,
                                                reference, steps, spec),
                        seed, spec.get("retry", False))
    result.update(spec, seconds=round(time.monotonic() - start, 2))
    (folder / "inference.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2)
    )


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    run(json.loads((folder / "request.json").read_text()), folder,
        float(sys.argv[2]) if len(sys.argv) == 3 else None)
