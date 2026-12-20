"""Interpretable diagnostics on raw frames before interpolation or effects."""
import numpy as np


def inspect_clip(frames, reference=None):
    if len(frames) != 24:
        raise ValueError("时序帧数不完整")
    rgb = np.stack([np.asarray(f.convert("RGB").resize((72, 128)), dtype=np.float32)
                    for f in frames])
    y = rgb @ np.array([.299, .587, .114])
    mean = y.mean(axis=(1, 2))
    delta = np.abs(np.diff(y, axis=0)).mean((1, 2))
    median = float(np.median(delta))
    # Second differences reject uniform exposure ramps.
    flicker = float(np.percentile(np.abs(np.diff(mean, n=2)), 95))
    cut = float(delta.max())
    issues = []
    if median < .45 or np.any(np.convolve((delta < .25).astype(int), np.ones(5)) == 5):
        issues.append("静帧")
    if flicker > 12:
        issues.append("亮度闪烁")
    if cut > max(30, median * 3.5) or median > 32:
        issues.append("画面跳变")
    if y.std((1, 2)).min() < 3 or mean.min() < 3 or mean.max() > 252:
        issues.append("曝光异常")
    report = dict(flicker=round(flicker, 2), peakChange=round(cut, 2),
                  motion=round(median, 2), issues=issues)
    if reference is not None:
        ref = np.asarray(reference.convert("RGB").resize((72, 128)), dtype=np.float32)
        drift = np.abs(rgb - ref).mean((1, 2, 3))
        report["referenceError"] = round(float(np.median(drift)), 2)
        if np.median(drift) > 49:
            issues.append("偏离参考画面")
    report["passed"] = not issues
    return report


def choose(generate, seed, retry):
    history = []
    for attempt in range(2 if retry else 1):
        candidate = (seed + attempt * 1009) % (2**31)
        try:
            result = generate(candidate)
        except (ValueError, RuntimeError) as error:
            if not str(error).startswith(("画面亮度异常", "时序模型输出近乎静止", "时序帧数不完整")):
                raise
            history.append(dict(seed=candidate, issues=[str(error)]))
            continue
        history.append(dict(seed=candidate, **result["quality"]))
        if result["quality"]["passed"] or not retry:
            return dict(result, attempts=history, actualSeed=candidate)
    raise ValueError("质检未通过，保留原镜头。" + " / ".join("、".join(a["issues"]) for a in history))
