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
