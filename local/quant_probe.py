"""Sample real Q4_K blocks. Does not load a complete checkpoint."""
import json
from pathlib import Path
import subprocess
import tempfile

REVISIONS=["5a512b15fc35d1b67a074cfe55a591be9e9ef9b5","5483c60ee17af446cbbdb95a939946ae4747b648"]


def download(url,start,count):
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/"range"
        subprocess.run(["curl","--http1.1","--max-time","100","--retry","6","--retry-all-errors",
            "--max-filesize",str(count),"-fsSL","-r",f"{start}-{start+count-1}",url,"-o",str(path)],check=True)
        result=path.read_bytes()
    if len(result)!=count:
        raise ValueError("量化权重分片不完整")
    return result


def sample(info,rev):
    repo,name,size=info
    url=f"https://huggingface.co/{repo}/resolve/{rev}/{name}"
    with tempfile.TemporaryDirectory() as base:
        path=Path(base)/"sample.gguf"
        with path.open("wb") as fp:
            fp.write(download(url,0,512*1024))
            fp.truncate(size)
        import gguf
        reader=gguf.GGUFReader(path)
        t=next(t for t in reader.tensors if t.tensor_type==gguf.GGMLQuantizationType.Q4_K
               and len(t.shape)==2 and t.shape[0]%256==0 and t.n_bytes>=144*256)
        blocks=download(url,t.data_offset,144*256)
        return t.name,blocks


def check(name,info,rev):
    import torch
    from diffusers.quantizers.gguf.utils import dequantize_blocks_Q4_K
    key,data=sample(info,rev)
    blocks=torch.frombuffer(bytearray(data),dtype=torch.uint8).reshape(-1,144)
    def run(device):
        matrix=dequantize_blocks_Q4_K(blocks.to(device),256,144,dtype=torch.float16)
        return (matrix@torch.ones((256,1),device=device,dtype=torch.float16)).cpu().float()
    cpu=run("cpu")
    gpu=run("mps")
    torch.testing.assert_close(gpu,cpu,rtol=.02,atol=.003)
    return {"model":name,"tensor":key,"blocks":len(blocks),
            "maxDiff":float((cpu-gpu).abs().max())}


if __name__=="__main__":
    from video_probe import FILES
    for (name,files),rev in zip(FILES.items(),REVISIONS,strict=True):
        print(json.dumps(check(name,files[0],rev)),flush=True)
