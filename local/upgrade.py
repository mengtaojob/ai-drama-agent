"""Optional M3.5 models. Reuse verified, resumable downloads."""
from weights import ROOT, MOTION, FILES, fetch, ThreadPoolExecutor, json, subprocess

POSE = "lllyasviel/control_v11p_sd15_openpose"
ADAPTER = "h94/IP-Adapter"
EIGHT = "animatediff_lightning_8step_diffusers.safetensors"
EXTRA = {
    POSE: ("9ae9f970358db89e211b87c915f9535c6686d5ba", "pose",
           ["config.json", "diffusion_pytorch_model.fp16.safetensors"]),
    MOTION: (FILES[MOTION][0], "motion", [EIGHT]),
    ADAPTER: ("018e402774aeeddd60609b4ecdb7e298259dc729", "adapter",
              ["models/image_encoder/config.json", "models/image_encoder/model.safetensors",
               "models/ip-adapter-plus_sd15.safetensors"]),
}


def installed(repo):
    _, folder, names = EXTRA[repo]
    return all((ROOT / folder / name).is_file() for name in names)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=["motion","adapter","pose"])
    options = parser.parse_args()
    jobs = []
    for repo, (rev, folder, names) in EXTRA.items():
        if options.only and options.only != folder:
            continue
        url = f"https://huggingface.co/api/models/{repo}/revision/{rev}?blobs=true"
        data = json.loads(subprocess.check_output(["curl", "-fsSL", "--retry", "3", url]))
        meta = {f["rfilename"]: f for f in data["siblings"]}
        for name in names:
            jobs.append((f"https://huggingface.co/{repo}/resolve/{rev}/{name}",
                         ROOT / folder / name, meta[name]))
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(fetch, jobs))
