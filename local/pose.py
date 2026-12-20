"""OpenPose COCO-18 conditioning for a single adult, in normalized coordinates."""
from math import sin, cos, pi
from PIL import Image, ImageDraw
from weights import ROOT

# Right limbs appear on the viewer's left. Indices follow the OpenPose body order.
EDGES = [(1,2),(1,5),(2,3),(3,4),(5,6),(6,7),(1,8),(8,9),(9,10),
         (1,11),(11,12),(12,13),(1,0),(0,14),(14,16),(0,15),(15,17)]
COLORS = [(255,0,0),(255,85,0),(255,170,0),(255,255,0),(170,255,0),
          (85,255,0),(0,255,0),(0,255,85),(0,255,170),(0,255,255),
          (0,170,255),(0,85,255),(0,0,255),(85,0,255),(170,0,255),
          (255,0,255),(255,0,170),(255,0,85)]


def skeleton(action, t):
    if action not in ("wave", "stride", "raise"):
        raise ValueError("未知人体动作")
    pts = [(.5,.157),(.5,.25),(.39,.25),(.36,.395),(.345,.52),
           (.61,.25),(.64,.395),(.655,.52),(.435,.527),(.42,.715),(.4,.91),
           (.565,.527),(.58,.715),(.6,.91),(.477,.144),(.523,.144),(.45,.16),(.55,.16)]
    if action == "wave":
        # Start at the outer extreme. Keep the wrist clear of the face.
        swing = cos(4*pi*t)
        x,y = .756+.028*swing,.255+.029*swing
        angle = .81*swing
        pts[6:8] = [(x,y),(x+.202*sin(angle),y-.12*cos(angle))]
    elif action == "raise":
        angle = pi*.86*(.5-.5*cos(pi*t))
        for i,sign in [(2,-1),(5,1)]:
            x,y = pts[i]
            for j,length in [(1,.14),(2,.124)]:
                x += sign*length*1.34*sin(angle+.08)
                y += length*cos(angle+.08)
                pts[i+j]=(x,y)
    else:
        for i,sign in [(8,-1),(11,1)]:
            phase = sign*sin(4*pi*t)
            x,y=pts[i]
            pts[i+1]=(x+sign*.04,.71-.065*max(phase,0))
            pts[i+2]=(x+sign*.075,.91-.096*max(phase,0))
            arm=i-6
            pts[arm+2]=(pts[arm][0]+sign*.105,.48+.048*phase)
    return pts


def render(action,t,size):
    w,h=size
    pts=[(round(x*w),round(y*h)) for x,y in skeleton(action,t)]
    im=Image.new("RGB",size)
    draw=ImageDraw.Draw(im)
    r=max(2,round(h/150))
    for (a,b),color in zip(EDGES,COLORS):
        draw.line((pts[a],pts[b]),fill=tuple(int(v*.65) for v in color),width=2*r)
    for (x,y),color in zip(pts,COLORS):
        draw.ellipse((x-r,y-r,x+r,y+r),fill=color)
    return im


def load_control():
    import torch
    from diffusers import ControlNetModel
    return ControlNetModel.from_pretrained(ROOT/"pose", variant="fp16", use_safetensors=True,
                                           local_files_only=True, torch_dtype=torch.float16)


def control_image(base, prompt, seed, folder, action, scale, adapter_scale):
    from image import rng, check_image, attach_adapter
    from diffusers import StableDiffusionControlNetPipeline
    pipe = StableDiffusionControlNetPipeline.from_pipe(base,controlnet=load_control()).to("mps")
    extra = {}
    if (folder/"hero.png").exists():
        attach_adapter(pipe,adapter_scale)
        extra["ip_adapter_image"] = Image.open(folder/"hero.png").convert("RGB")
    pose = render(action, 0, (384,672))
    pose.save(folder/"pose.png")
    im=pipe(prompt, image=pose, generator=rng(seed), num_inference_steps=20,
            controlnet_conditioning_scale=scale, guidance_scale=7,
            negative_prompt="cropped, text, watermark, extra arms, multiple people",**extra).images[0]
    check_image(im)
    im.save(folder/"keyframe.png")
