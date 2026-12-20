"""Generate three independent angle candidates from one immutable cast asset."""
import sys
from pathlib import Path
from image import load_image, attach_adapter, rng, check_image
from PIL import Image
import torch

ANGLES = {"front":"front view, facing viewer, symmetrical",
          "side":"strict side profile view, facing left, seen from the side",
          "back":"back view, facing away, seen from behind, back to viewer"}


@torch.inference_mode()
def generate(folder, prompt, seed, scale):
    pipe = load_image()
    attach_adapter(pipe, scale)
    original=Image.open(folder/"portrait.png").convert("RGB")
    for i,(name,angle) in enumerate(ANGLES.items()):
        negative="multiple views, duplicate, cropped, watermark, text, collage, distorted, extra limbs"
        if name!="front":
            negative+=", front view, looking at viewer"
        if name=="back":
            negative+=", visible face, visible eyes"
        frame=pipe(f"{angle}, full body, {prompt}, plain studio background, soft light, {angle}",
                   negative_prompt=negative,ip_adapter_image=original,
                   generator=rng(seed+i),width=384,height=672,num_inference_steps=20,
                   guidance_scale=7.5).images[0]
        check_image(frame)
        frame.save(folder/f"{name}.png")


if __name__=="__main__":
    generate(Path(sys.argv[1]),sys.argv[2],int(sys.argv[3]),float(sys.argv[4]))
