"""Offline compatibility probe, no pretrained parameters or quality estimates."""
import json
import subprocess
import shutil
import torch
from diffusers import WanTransformer3DModel, LTXVideoTransformer3DModel

# File sizes taken from Hugging Face metadata. Excludes VAE, runtime and activations.
FILES = {
    "Wan2.1-T2V-1.3B": [
        ("samuelchristlie/Wan2.1-T2V-1.3B-GGUF", "Wan2.1-T2V-1.3B-Q4_K_M.gguf", 982716640),
        ("city96/umt5-xxl-encoder-gguf", "umt5-xxl-encoder-Q4_K_M.gguf", 3655145312),
    ],
    "LTX-Video-2B-v0.9": [
        ("city96/LTX-Video-gguf", "ltx-video-2b-v0.9-Q4_K_M.gguf", 1416032768),
        ("city96/t5-v1_1-xxl-encoder-gguf", "t5-v1_1-xxl-encoder-Q4_K_M.gguf", 2896123072),
    ],
}


@torch.inference_mode()
def probe(name):
    torch.manual_seed(42)
    def noise(*size):
        return torch.randn(*size,dtype=torch.float16,device="mps")
    timestep=torch.tensor([500],device="mps")
    if name.startswith("Wan"):
        model=WanTransformer3DModel(num_layers=1,num_attention_heads=4,
                 attention_head_dim=64,text_dim=128,ffn_dim=512)
        args=dict(hidden_states=noise(1,16,3,16,16),encoder_hidden_states=noise(1,16,128))
    else:
        model=LTXVideoTransformer3DModel(num_layers=1,num_attention_heads=4,
                 attention_head_dim=64,cross_attention_dim=256,caption_channels=128)
        args=dict(hidden_states=noise(1,192,128),encoder_hidden_states=noise(1,16,128),
                  encoder_attention_mask=torch.ones(1,16,device="mps"),
                  num_frames=3,height=8,width=8)
    result=model.eval().to("mps",torch.float16)(**args,timestep=timestep).sample
    torch.mps.synchronize()
    if result.shape!=args["hidden_states"].shape or not torch.isfinite(result).all():
        raise ValueError("输出维度或数值异常")
    return list(result.shape)


if __name__=="__main__":
    report={"scope":"random one-layer FP16 forward only; no GGUF loading or full inference",
            "ram":int(subprocess.check_output(["sysctl","-n","hw.memsize"])),
            "diskFree":shutil.disk_usage(".").free,
            "recommendedMPS":torch.mps.recommended_max_memory()}
    for name,files in FILES.items():
        entry={"files":files,"twoFilesBytes":sum(row[-1] for row in files)}
        try:
            entry["outputShape"]=probe(name)
        except Exception as exc:
            entry["error"]=str(exc)[:400]
        report[name]=entry
    print(json.dumps(report,ensure_ascii=False,indent=2))
    if any("error" in report[name] for name in FILES):
        raise SystemExit(1)
