"""Temporal diffusion; every source frame comes from the motion UNet."""

from image import check_image, rng
import torch
import numpy as np
from PIL import Image
from diffusers import (
    AnimateDiffPipeline,
    AnimateDiffVideoToVideoPipeline,
    EulerDiscreteScheduler,
    MotionAdapter,
)
from safetensors.torch import load_file
from weights import ROOT, MOTION, FILES


from upgrade import EIGHT
from direction import guide, ACTIONS, sparkle


def load_motion(base, conditioned, steps=4, pose=None):
    path = ROOT / "motion" / (EIGHT if steps == 8 else FILES[MOTION][1][0])
    adapter = MotionAdapter().half()
    adapter.load_state_dict(load_file(path), strict=True)
    scheduler = EulerDiscreteScheduler.from_config(
        base.scheduler.config,
        timestep_spacing="trailing",
        beta_schedule="linear",
        use_karras_sigmas=False,
    )
    cls = AnimateDiffVideoToVideoPipeline if conditioned else AnimateDiffPipeline
    extra = {}
    if pose:
        from diffusers import AnimateDiffControlNetPipeline, AnimateDiffVideoToVideoControlNetPipeline
        from pose import load_control
        cls = AnimateDiffVideoToVideoControlNetPipeline if conditioned else AnimateDiffControlNetPipeline
        extra["controlnet"] = load_control()
    pipe = cls(
        **extra,
        vae=base.vae,
        tokenizer=base.tokenizer,
        text_encoder=base.text_encoder,
        unet=base.unet,
        motion_adapter=adapter,
        scheduler=scheduler,
    )
    pipe.vae.enable_slicing()
    return pipe.to("mps", torch.float16)


def measure(images):
    pixels = np.stack([np.asarray(im.convert("L"), dtype=np.float32) for im in images])
    delta = np.abs(np.diff(pixels, axis=0)).mean(axis=(1, 2))
    if not np.isfinite(delta).all() or np.median(delta) < 0.45:
        raise ValueError("时序模型输出近乎静止，未发布。请换种子或使用文生视频。")
    return {
        "frames": len(images),
        "meanChange": round(float(delta.mean()), 3),
        "medianChange": round(float(np.median(delta)), 3),
    }


@torch.inference_mode()
def video(pipe, prompt, seed, out, reference=None, steps=4, spec=None):
    count, width, height = 24, 288, 512
    direction = (spec or {}).get("direction", {})
    action = ACTIONS.get(direction.get("action"))
    if action:
        prompt = action + ", " + prompt
    if reference:
        image = Image.open(reference).convert("RGB").resize((width, height))
        args = dict(video=guide(image, count, direction.get("camera")), strength=direction.get("strength", 0.66), enforce_inference_steps=True)
    else:
        args = dict(num_frames=count)
    if (spec or {}).get("pose"):
        from pose import render
        poses = [render(spec["pose"],i/(count-1),(width,height)) for i in range(count)]
        camera = direction.get("camera") if reference else None
        if spec.get("multiPose"):
            from pose_sequence import phase
            track = []
            for i in range(count):
                index = phase(spec["pose"], i, count)
                with Image.open(out/f"phase{index}.png") as im:
                    still = im.convert("RGB").resize((width,height))
                track.append(guide(still,count,camera)[i])
            args["video"] = track
        if camera and camera != "fixed":
            poses = [guide(p,count,camera)[i] for i,p in enumerate(poses)]
        args.update(conditioning_frames=poses, controlnet_conditioning_scale=spec.get("poseScale", .85))
        poses[0].save(out/"pose.png")
    frames = pipe(
        prompt=prompt,
        generator=rng(seed),
        guidance_scale=1.0,
        num_inference_steps=steps,
        decode_chunk_size=2,
        width=width,
        height=height,
        **args,
    ).frames[0]
    if len(frames) != count:
        raise ValueError("时序帧数不完整")
    from continuity import apply_grade
    frames = apply_grade(frames, out, spec or {})
    for frame in frames:
        check_image(frame)
    from quality import inspect_clip
    measure(frames)
    raw = inspect_clip(frames)
    if direction and raw["flicker"] > 4:
        from continuity import stabilize
        frames = stabilize(frames)
    metrics = measure(frames)
    metrics["rawFlicker"] = raw["flicker"]
    ref = apply_grade([image], out, spec or {})[0] if reference else None
    metrics["quality"] = inspect_clip(frames, ref)
    frames = [sparkle(f, direction.get("star"), i/(count-1)) for i,f in enumerate(frames)]
    for i, frame in enumerate(frames):
        frame.save(out / f"{i:03}.png")
    sheet = Image.new("RGB", (width * 4, height))
    for i in range(4):
        sheet.paste(frames[i * 7], (width * i, 0))
    sheet.save(out / "sequence.png")
    return metrics
