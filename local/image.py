"""Render an original keyframe with the local SD 1.5 checkpoint."""

import os

os.environ.update(
    HF_HUB_OFFLINE="1",
    TRANSFORMERS_OFFLINE="1",
    PYTORCH_ENABLE_MPS_FALLBACK="1",
    TOKENIZERS_PARALLELISM="false",
)
import time
from pathlib import Path
from PIL import ImageStat
import torch
from diffusers import StableDiffusionPipeline, DPMSolverMultistepScheduler
from weights import ROOT


def rng(seed):
    return torch.Generator(device="cpu").manual_seed(seed)


def load_image():
    if not torch.backends.mps.is_available():
        raise RuntimeError("请使用支持 Metal 的 Apple Silicon Mac")
    pipe = StableDiffusionPipeline.from_pretrained(
        ROOT / "sd15",
        torch_dtype=torch.float16,
        variant="fp16",
        use_safetensors=True,
        local_files_only=True,
        safety_checker=None,
        feature_extractor=None,
        requires_safety_checker=False,
    )
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(
        pipe.scheduler.config, use_karras_sigmas=True
    )
    return pipe.to("mps")


def check_image(image):
    stats = ImageStat.Stat(image.convert("L"))
    if stats.stddev[0] < 3 or not 3 < stats.mean[0] < 252:
        raise RuntimeError("画面亮度异常，请更换随机种子或提示词")


@torch.inference_mode()
def keyframe(pipe, prompt, seed, out: Path):
    start = time.monotonic()
    image = pipe(
        prompt,
        negative_prompt="text, watermark, border, collage, low quality, blurry, deformed",
        generator=rng(seed),
        width=384,
        height=672,
        num_inference_steps=16,
        guidance_scale=7.0,
    ).images[0]
    check_image(image)
    image.save(out / "keyframe.png")
    return round(time.monotonic() - start, 2)


def attach_adapter(pipe, scale):
    pipe.load_ip_adapter(str(ROOT / "adapter"), subfolder="models",
                         weight_name="ip-adapter-plus_sd15.safetensors",
                         local_files_only=True)
    pipe.set_ip_adapter_scale(scale)


@torch.inference_mode()
def recast(pipe, prompt, seed, out, method, framing, redraw=0.54, adapter_scale=0.63):
    """Use one stored project frame as appearance reference. Never load user paths."""
    from PIL import Image, ImageOps
    from diffusers import StableDiffusionImg2ImgPipeline

    source = Image.open(out / "hero.png").convert("RGB")
    if framing == "close":
        source = ImageOps.fit(source, (384, 672), bleed=0.16)
    elif framing == "detail":
        source = source.crop((96, 305, 288, 641)).resize((384, 672), Image.Resampling.LANCZOS)
    elif framing == "reverse":
        source = ImageOps.mirror(source)

    args = dict(prompt=prompt, generator=rng(seed), guidance_scale=7,
                negative_prompt="duplicate, extra limbs, deformed, text, watermark, blurry")
    if method == "adapter":
        attach_adapter(pipe, adapter_scale)
        result = pipe(**args, ip_adapter_image=source, width=384, height=672,
                      num_inference_steps=20)
    else:
        editor = StableDiffusionImg2ImgPipeline.from_pipe(pipe)
        result = editor(**args, image=source, strength=redraw, num_inference_steps=24)
    image = result.images[0]
    check_image(image)
    image.save(out / "keyframe.png")
