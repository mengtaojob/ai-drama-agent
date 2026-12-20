"""ControlNet key poses for a single, centered full-body character."""
from PIL import Image, ImageDraw, ImageFilter
from pose import render, load_control
from image import rng, check_image
from diffusers import StableDiffusionControlNetInpaintPipeline


def mask_for(action, size):
    w,h=size
    mask=Image.new("L",size)
    draw=ImageDraw.Draw(mask)
    if action in ("wave","raise"):
        draw.rectangle((.59*w,.025*h,w,.615*h),fill=255)
        if action=="raise":
            draw.rectangle((0,.025*h,.41*w,.615*h),fill=255)
    elif action=="stride":
        draw.rectangle((.23*w,.51*h,.77*w,h),fill=255)
    return mask


def phase(action,index,count):
    if action=="raise":
        return round(6*index/(count-1))
    if action=="wave":
        return abs((index+6)%12-6)
    return round((index%12)/2)%6


def paint(base, source, spec, out):
    pipe=StableDiffusionControlNetInpaintPipeline.from_pipe(
        base,controlnet=load_control()).to("mps")
    action=spec["pose"]
    mask=mask_for(action,source.size)
    blend=mask.filter(ImageFilter.GaussianBlur(4))
    source.save(out/"phase0.png")
    for i in range(1,6 if action=="stride" else 7):
        t=i/(6 if action=="raise" else 12 if action=="stride" else 24)
        result=pipe(spec["prompt"],image=source,mask_image=mask,
                    control_image=render(action,t,source.size),
                    generator=rng(spec["seed"]),strength=.79,guidance_scale=7.,
                    negative_prompt="extra arms, extra legs, cropped, watermark, distorted",
                    controlnet_conditioning_scale=spec.get("poseScale",.9),
                    num_inference_steps=16,width=source.width,height=source.height).images[0]
        im=Image.composite(result,source,blend)
        check_image(im)
        im.save(out/f"phase{i}.png")
