from train import *
from infer import *
import hashlib
def run():
    p=weights('selected.npz');q=weights('decoder.npz')
    rng=np.random.default_rng(366)
    R,x=noise(rng,8,24);y=weights('example.npz')
    s=rng.random((8,1,1)); G=exp(np.array([1.1,.9,-.4]));a=np.array([2.,-3.,1.])
    cond={**y,'Ra':G@y['Ra'],'ta':(y['ta']@G.T+a)*y['anchor_mask'][...,None]}
    T,t,*_=forward(p,R,x,y,s);U,u,*_=forward(p,G@R,x@G.T+a,cond,s)
    err=max(abs(U-G@T).max(),abs(u-t@G.T-a).max())
    assert err<1e-10
    assert np.allclose(fape(G@T,t@G.T+a,T,t),0)
    F=np.diag([1,1,-1]); mirror=fape(F@T@F,t@F,T,t).mean()
    assert mirror>.01
    assert np.allclose(np.linalg.det(T),1)
    assert max(abs(t.mean(1)).ravel())<1e-10
    assert np.allclose(exp(log(R)),R,atol=1e-8)
    orig=weights('predictions_24.npz')
    o=reconstruct(y,seed=9182)
    for k,v in o.items():assert np.allclose(orig[k][:8],v,atol=1e-7),k
    print('reloaded outputs match; equivariance max abs error',err,flush=True)
    out=dict(equivariance_max_abs_error=float(err),mirror_fape=mirror,smoke_count=8,
             flow_parameters=sum(x.size for x in p.values()),decoder_parameters=sum(x.size for x in q.values()))
    if not DATA.exists():return
    f=weights(DATA/'test_verifier_faults.npz')
    flags=[]
    for i in range(len(f['R'])):
        keep=f['cycle_valid'][i].astype(bool)
        v=vf.verify_configuration(f['R'][i].astype(float),f['t'][i].astype(float),r_excl=float(f['r_excl']),
              **{k:f[k][i] for k in ('dist_mask','dist_min','dist_max')},
              **{k:f[k][i][keep] for k in ('cycle_edges','cycle_rel_R','cycle_rel_t')})
        flags.append(v['valid']==f['expected_valid'][i])
    out['verifier_correct']={k.item():int(np.sum(np.array(flags)[f['fault_type']==k])) for k in np.unique(f['fault_type'])}
    out['verifier_total']=len(flags)
    seen=set();counts={}
    for path in sorted(DATA.glob('*.npz')):
        if 'faults' in path.name: continue
        d=load(path); new={hashlib.sha256(x.tobytes()).digest() for x in d['t']}
        assert len(new)==len(d['t']) and not new&seen
        seen|=new; counts[path.stem]=len(new)
    out['unique_position_arrays']=counts
    out['phase2_recheck']=sum(gate(r,t,take(observe(data),i))['valid'] for data in [load('accepted.npz')] for i,(r,t) in enumerate(zip(data['R'],data['t'])))
    print(out);Path('checks.json').write_text(json.dumps(out,indent=2,default=int))
if __name__=='__main__':run()
