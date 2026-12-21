"""Read-only diagnostics. Run with SE3_ROOT pointing at the extracted SE3 folder."""
import os,sys,hashlib,csv,json
from pathlib import Path
import numpy as np
ROOT=Path(os.environ.get("SE3_ROOT",Path(__file__).resolve().parent/'SE3')).resolve()
MD=ROOT/'model'
DATA=ROOT/'se3_manifold_pkg/data'
OUT=Path(os.environ.get('AUDIT_OUT','results')).resolve()
if OUT==ROOT or ROOT in OUT.parents: raise ValueError('Keep outputs outside the frozen run')
OUT.mkdir(exist_ok=True,parents=True)
sys.dont_write_bytecode=True
def integrity():
    manifest=ROOT/'SHA256SUMS'
    if hashlib.sha256(manifest.read_bytes()).hexdigest()!='60a01610a1cfaaffba969747ef821e3c6482bc3d5a528ace60ae2c1b4ea8c215':
        raise ValueError('Expected original run 01 manifest')
    for line in manifest.read_text().splitlines():
        digest,path=line.split('  ',1)
        if hashlib.sha256((ROOT/path).read_bytes()).hexdigest()!=digest: raise ValueError(path)
integrity()
sys.path.insert(0,str(MD))
import geo,project,verifier as vf,infer
def write(name,obj):
    (OUT/(name+'.json')).write_text(json.dumps(obj,indent=2,default=lambda x:x.item(),allow_nan=False)+'\n')
def table(name,rows):
    with (OUT/(name+'.csv')).open('w',newline='') as fp:
        w=csv.DictWriter(fp,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def split(n):
    data=geo.load(DATA/('val_stage2_n24.npz' if n==24 else 'test_ood_long_n40.npz'))
    return data,geo.observe(data),geo.weights(MD/f'predictions_{n}.npz'),None if n==24 else 6.2
def collisions(t):
    i,j=np.triu_indices(len(t),3)
    return (j-i)[np.linalg.norm(t[i]-t[j],axis=1)<.899]
