"""Guide diffusion with a camera trajectory. Render the optional prop after QC."""
from math import pi, sin, cos
from PIL import Image, ImageDraw, ImageFilter

ACTIONS = {
    "reach": "reaches a paw forward and touches the water",
    "run": "running quickly through splashing water",
    "leap": "leaps upwards into the air",
    "look": "turns head slowly and gazes upwards",
}


def guide(image, count, camera):
    if not camera or camera == "fixed":
        return [image] * count
    w, h = image.size
    frames = []
    for i in range(count):
        t = i / (count - 1)
        t = t * t * (3 - 2 * t)
        crop = 0.14 * (t if camera == "push" else 1 - t if camera == "pull" else 1)
        x = crop * w * (t if camera == "right" else 1-t if camera == "left" else .5)
        y = crop * h * (1-t if camera == "up" else .5)
        frames.append(image.resize((w, h), Image.Resampling.BICUBIC,
                                   (x, y, x+w*(1-crop), y+h*(1-crop))))
    return frames


def star_position(path, t):
    if path == "discover":
        return .80, .74 + .012*sin(t*2*pi)
    if path == "lift":
        return .81-.06*t, .78-.18*t-.045*sin(pi*t)
    if path == "drift":
        return .22+.10*sin(2*pi*t), .61-.07*sin(3*pi*t)
    if path == "launch":
        return .83-.18*t, .65-.6*t*t
    return .65-.16*t, .77-.6*(2*t-t*t)


def sparkle(image, path, t):
    if not path or path == "off":
        return image
    w, h = image.size
    x, y = star_position(path, t)
    x, y = w*x, h*y
    r = w*(.051+.005*sin(t*5*pi))*(1-.88*t if path == "sky" else 1)
    light = Image.new("RGBA", image.size)
    draw = ImageDraw.Draw(light)
    draw.ellipse((x-r*1.9,y-r*1.9,x+r*1.9,y+r*1.9), fill=(255,165,30,180))
    result = Image.alpha_composite(image.convert("RGBA"), light.filter(ImageFilter.GaussianBlur(r)))
    draw = ImageDraw.Draw(result)
    points = []
    for i in range(10):
        a = i*pi/5 + .17*sin(5*t)
        d = r if i % 2 == 0 else .49*r
        points.append((x+sin(a)*d, y-cos(a)*d))
    draw.polygon(points, fill="#fff7bc", outline="#ffd353")
    for i in range(9):
        a = i*2.4+t
        d = r*(1.35+(i*.37+t)%1*1.5)
        px, py = x+cos(a)*d, y+sin(a)*d
        draw.ellipse((px-0.7,py-0.7,px+0.7,py+0.7),fill="#fff2a2")
    return result.convert("RGB")
