"""Offline readiness probe. Does not fetch weights."""

from weights import FILES, BASE, ROOT
from upgrade import installed, MOTION, ADAPTER, POSE
import json
import torch
from safetensors import safe_open


def check():
    missing = []
    for repo, (_, names) in FILES.items():
        for name in names:
            file = ROOT / ("sd15" if repo == BASE else "motion") / name
            if not file.is_file():
                missing.append(name)
            elif file.suffix == ".safetensors":
                with safe_open(file, framework="pt", device="cpu") as f:
                    if not f.keys():
                        missing.append(name)
    mps = torch.backends.mps.is_available()
    image = mps and not any(
        x.startswith(
            (
                "text_encoder/",
                "unet/",
                "vae/",
                "tokenizer/",
                "scheduler/",
                "model_index",
            )
        )
        for x in missing
    )
    return dict(
        image=image,
        pose=mps and installed(POSE),
        eight=mps and installed(MOTION),
        adapter=mps and installed(ADAPTER),
        mps=mps,
        torch=torch.__version__,
        missing=missing,
        ready=mps and not missing,
    )


if __name__ == "__main__":
    result = check()
    print(json.dumps(result))
    raise SystemExit(0 if result["ready"] else 1)
