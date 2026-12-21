"""One verified self-training round on independent, partial synthetic observations."""
from train import *
from project import *
from generator import generate_dataset
def pool(p,y,rng,M=4,steps=16):
    R,x=sample(p,{k:v.repeat(M,axis=0) for k,v in y.items()},rng,steps)
    return R.reshape((-1,M)+R.shape[1:]),x.reshape((-1,M)+x.shape[1:])
def generate(p):
    rng=np.random.default_rng(22099)
    raw,stats=generate_dataset(240,24,2,994427,.90)
    d={k:v.astype(float) if v.dtype.kind=='f' else v for k,v in raw.items() if v.ndim and k in ('R','t','anchor_mask','dist_min','dist_max','dist_mask','dist_obs','cycle_valid','cycle_edges','cycle_rel_R','cycle_rel_t')}
    y=observe(d); del raw,d
    samples=[];counter=0;valid=0;counts=[];records=[]
    for start in range(0,240,8):
        yy=take(y,slice(start,start+8))
        Rs,xs=pool(p,yy,rng)
        for idx,(frames,ts) in enumerate(zip(Rs,xs)):
            cond=take(yy,idx);accepted={}
            for k,(Q,z) in enumerate(zip(frames,ts)):
                counter+=1; ids=modes(Q)
                R,x,cost=project(cond,ids)
                ok=gate(R,x,cond)['valid'];valid+=ok
                records.append([start+idx,k,float(cost),bool(ok)])
                if ok: accepted[tuple(ids)]=(R,x)
            counts.append(len(accepted))
            # At most one label per conditioning record, uniformly over distinct accepted mode strings.
            if accepted:
                R,x=list(accepted.values())[rng.integers(len(accepted))]
                samples.append({**{k:v for k,v in cond.items() if k not in ('Ra','ta')},'R':R,'t':x})
        if start%40==0:print(start+8,valid,len(samples),flush=True)
    Path('gate_records.json').write_text(json.dumps(records))
    summary=dict(seed=994427,conditions=240,candidates=counter,passed=valid,retained=len(samples),distinct_per_condition=counts)
    Path('gate.json').write_text(json.dumps(summary,indent=1))
    print('accepted',valid,'retained',len(samples),flush=True)
    if not samples: raise RuntimeError('No verified examples')
    data={k:np.stack([s[k] for s in samples]) for k in samples[0]}
    return data
def fit(silver):
    teacher=weights('mixed.npz');p={k:v.copy() for k,v in teacher.items()}
    gold=load(DATA/'train_stage2_motifs.npz')
    val=load(DATA/'val_stage2_n24.npz')
    opt=Adam(p);rng=np.random.default_rng(601);history=[]
    def score():
        vrng=np.random.default_rng(555); vals=[]
        for i in range(0,150,15):
            d=take(val,slice(i,i+15)); R,x=sample(p,observe(d),vrng,16)
            vals.extend(fape(R,x,d['R'],d['t']))
        return float(np.mean(vals))
    best=score(); hist=[dict(step=0,generated=best,bridge=validate(p,val))]
    np.savez('selected.npz',**p)
    for step in range(1,601):
        a=take(gold,rng.integers(len(gold['R']),size=12));b=take(silver,rng.integers(len(silver['R']),size=4))
        dd={k:np.concatenate([a[k],b[k]]) for k in gold}
        s=rng.uniform(0,.999,(16,1,1))**1.35
        br=bridge(rng,dd['R'],dd['t'],s)
        L,g=loss_grad(p,dd,br,s,alpha=.15,teacher=teacher)
        opt.step(p,g,.00016*(1-.75*step/600))
        if step%100==0:
            v=score();hist.append(dict(step=step,generated=v,bridge=validate(p,val)))
            print(hist[-1],flush=True)
            if v<best:
                best=v;np.savez('selected.npz',**p)
    Path('phase2_history.json').write_text(json.dumps(hist,indent=1))
    np.savez('phase2.npz',**p)
if __name__=='__main__':
    p=weights('mixed.npz');silver=generate(p)
    np.savez_compressed('accepted.npz',**silver)
    fit(silver)
