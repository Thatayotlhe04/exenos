"""Recover the unsaved proposal set from the archived generator, seeds and teacher."""
from common import *
import generator,phase2
def angles(R):
    U=geo.tr(R[:,:-1])@R[:,1:]
    return np.stack([np.arctan2(U[...,2,0],U[...,1,0]),np.arctan2(U[...,0,2],-U[...,0,1])],-1)
def distances(a,b=None):
    # Same-length pairwise chord RMS on the angle torus, in [0,2].
    def embed(x):return np.column_stack([np.cos(x).reshape(len(x),-1),np.sin(x).reshape(len(x),-1)])
    u=embed(a);v=u if b is None else embed(b)
    return np.sqrt(np.maximum(0,2-4*(u@v.T)/u.shape[1]))
def profile(R,ref):
    ids=project.modes(R);counts=np.eye(3,dtype=int)[ids].sum(1)
    hist=counts.sum(0);p=hist/hist.sum()
    q=angles(R);D=distances(q);diff=D[np.triu_indices(len(D),1)]
    nearest=distances(q,ref).min(1)
    return dict(n=R.shape[1],chains=len(R),link_counts=hist.tolist(),link_shares=p.tolist(),
        dominant_counts=np.bincount(counts.argmax(1),minlength=3).tolist(),
        contains=(counts>0).sum(0).tolist(),mixed=int(((counts>0).sum(1)>1).sum()),
        unique_mode_strings=len(np.unique(ids,axis=0)),entropy_nats=float(-np.sum(p[p>0]*np.log(p[p>0]))),
        pair_mean=diff.mean(),pair_median=np.median(diff),nearest_original_median=np.median(nearest))
def run():
    rng=np.random.default_rng(22099);teacher=geo.weights(MD/'mixed.npz')
    raw,_=generator.generate_dataset(240,24,2,994427,.90)
    obs=geo.observe({k:v.astype(float) if v.dtype.kind=='f' else v for k,v in raw.items() if v.ndim})
    records=json.loads((MD/'gate_records.json').read_text())
    original=[geo.load(next(DATA.glob(f'train_stage{i}_*.npz')))['R'] for i in (1,2,3)]
    # Primary reference is the length-matched set.
    ref=angles(original[1])
    pool=[];passed=[];keep=[];audit=[];delta=[]
    for start in range(0,240,8):
        y=geo.take(obs,slice(start,start+8))
        Q,_=phase2.pool(teacher,y,rng)
        for idx,frames in enumerate(Q):
            c=geo.take(y,idx);acc={}
            for k,A in enumerate(frames):
                ids=project.modes(A);R,t,cost=project.project(c,ids)
                ok=project.gate(R,t,c)['valid'];r=records[len(pool)]
                assert (r[0],r[1],r[3])==(start+idx,k,ok) and np.isclose(cost,r[2],rtol=1e-7,atol=1e-9)
                delta.append(abs(cost-r[2]));pool.append(A)
                counts=np.bincount(ids,minlength=3)
                audit.append(dict(condition=start+idx,draw=k,length=24,passed=int(ok),dominant=counts.argmax(),helical=counts[0],planar=counts[1],minor=counts[2],cost=cost))
                if ok:passed.append(R);acc[tuple(ids)]=(R,t)
            if acc:keep.append(list(acc.values())[rng.integers(len(acc))])
    saved=geo.load(MD/'accepted.npz')
    for key,x in zip(['R','t'],zip(*keep)):np.testing.assert_allclose(x,saved[key],atol=1e-8)
    report={f'train{len(R[0])}':profile(R,angles(R)) for R in original}
    for k,arr in [('proposed',np.array(pool)),('accepted',np.array(passed)),('retained',saved['R'])]:
        report[k]=profile(arr,ref)
        # Equal-length local windows allow a comparison to all 1,100 original chains.
        refs=np.concatenate([angles(R)[:,:11] for R in original])
        report[k]['nearest_prefix11_all1100_median']=np.median(distances(angles(arr)[:,:11],refs).min(1))
    report['max_cost_replay_difference']=max(delta)
    table('proposals',audit);write('diversity',report);print(report)
if __name__=='__main__':run();integrity()
