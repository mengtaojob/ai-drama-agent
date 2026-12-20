"""Fetch the exact safetensors and configuration used for local generation."""

from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import subprocess, json, hashlib, shutil, time

ROOT = Path(__file__).resolve().parents[1] / ".models"
BASE = "stable-diffusion-v1-5/stable-diffusion-v1-5"
MOTION = "ByteDance/AnimateDiff-Lightning"
FILES = {
    BASE: (
        "451f4fe16113bff5a5d2269ed5ad43b0592e9a14",
        [
            "model_index.json",
            "scheduler/scheduler_config.json",
            "tokenizer/merges.txt",
            "tokenizer/vocab.json",
            "tokenizer/tokenizer_config.json",
            "tokenizer/special_tokens_map.json",
            "text_encoder/config.json",
            "text_encoder/model.fp16.safetensors",
            "unet/config.json",
            "unet/diffusion_pytorch_model.fp16.safetensors",
            "vae/config.json",
            "vae/diffusion_pytorch_model.fp16.safetensors",
        ],
    ),
    MOTION: (
        "027c893eec01df7330f5d4b733bc9485ee02e8b2",
        ["animatediff_lightning_4step_diffusers.safetensors"],
    ),
}


def fetch(item):
    url, path, info = item
    path.parent.mkdir(parents=True, exist_ok=True)

    def valid(file):
        if not file.exists() or file.stat().st_size != info["size"]:
            return False
        if "lfs" in info:
            with file.open("rb") as stream:
                return (
                    hashlib.file_digest(stream, "sha256").hexdigest()
                    == info["lfs"]["sha256"]
                )
        return (
            hashlib.sha1(
                b"blob " + str(info["size"]).encode() + b"\0" + file.read_bytes()
            ).hexdigest()
            == info["blobId"]
        )

    if valid(path):
        return
    tmp = path.with_suffix(".part")
    print("下载", path.name, info["size"], flush=True)
    chunk = 8 * 1024**2

    def get(start):
        target = path.with_suffix(f".part-{start}")
        end = min(start + chunk, info["size"]) - 1
        for attempt in range(18):
            if target.exists() and target.stat().st_size == end - start + 1:
                return target
            offset = (
                target.stat().st_size if target.exists() and info["size"] > chunk else 0
            )
            if offset > end - start + 1:
                target.unlink()
                offset = 0
            args = [
                "curl",
                "--http1.1",
                "-fsSL",
                "--max-time",
                "420",
                "--connect-timeout",
                "20",
                "--speed-limit",
                "12000",
                "--speed-time",
                "35",
            ]
            if info["size"] > chunk:
                args += ["-r", f"{start+offset}-{end}"]
            with target.open("ab" if offset else "wb") as stream:
                if (
                    subprocess.call(args + [url], stdout=stream) == 0
                    and target.stat().st_size == end - start + 1
                ):
                    return target
            time.sleep(min(8, 1 + attempt))
        raise RuntimeError(f"下载中断 {path} {start}")

    # Allocate connections in proportion to checkpoint size.
    workers = (
        10 if info["size"] > 1_000_000_000 else 12 if info["size"] > 500_000_000 else 2
    )
    with ThreadPoolExecutor(workers) as pool:
        parts = list(pool.map(get, range(0, info["size"], chunk)))
    with tmp.open("wb") as out:
        for part in parts:
            with part.open("rb") as f:
                shutil.copyfileobj(f, out)
    for part in parts:
        part.unlink()
    if not valid(tmp):
        tmp.unlink()
        raise ValueError(f"权重校验失败 {path}")
    tmp.replace(path)
    print("完成", path.name, flush=True)


if __name__ == "__main__":
    jobs = []
    for repo, (rev, files) in FILES.items():
        url = f"https://huggingface.co/api/models/{repo}/revision/{rev}?blobs=true"
        data = json.loads(
            subprocess.check_output(
                [
                    "curl",
                    "--http1.1",
                    "--retry-all-errors",
                    "--max-time",
                    "30",
                    "-fsSL",
                    "--retry",
                    "3",
                    url,
                ]
            )
        )
        meta = {f["rfilename"]: f for f in data["siblings"]}
        for name in files:
            jobs.append(
                (
                    f"https://huggingface.co/{repo}/resolve/{rev}/{name}",
                    ROOT / ("sd15" if repo == BASE else "motion") / name,
                    meta[name],
                )
            )
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(fetch, sorted(jobs, key=lambda x: -x[2]["size"])))
