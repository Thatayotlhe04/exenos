"""Mixed-length consolidation. Checkpoint selection uses validation only."""
from train import *
def refine():
    rng=np.random.default_rng(1609)
    p=weights('phase1.npz');opt=Adam(p)
    ds=[load(next(DATA.glob('train_stage%d_*.npz'%i))) for i in (1,2,3)]
    val=load(DATA/'val_stage2_n24.npz')
    best=1e9;hist=[]
    for step in range(6001):
        if step%300==0:
            scores=[]
            vrng=np.random.default_rng(555)
            for i in range(0,150,15):
                d=take(val,slice(i,i+15));R,x=sample(p,observe(d),vrng,16)
                scores.extend(fape(R,x,d['R'],d['t']))
            f=float(np.mean(scores));v=validate(p,val)
            hist.append(dict(step=step,generated=f,bridge=v))
            print(hist[-1],flush=True)
            if f<best: best=f;np.savez('mixed.npz',**p)
            Path('mixed_history.json').write_text(json.dumps(hist,indent=1))
        if step==6000: break
        d=ds[rng.choice(3,p=[.08,.54,.38])]
        dd=take(d,rng.integers(len(d['t']),size=16));s=rng.uniform(0,.999,(16,1,1))**1.35
        br=bridge(rng,dd['R'],dd['t'],s)
        L,g=loss_grad(p,dd,br,s,alpha=.15)
        opt.step(p,g,.00012+.00068*(1-step/6000))
if __name__=='__main__':refine()
