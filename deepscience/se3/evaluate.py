from infer import *
from train import DATA,validate,init
import json,sys,csv
def summarize(tag,rg):
    d=load(DATA/(tag+'.npz'));y=observe(d)
    T,t=d['R'],d['t'];b,n=t.shape[:2]
    if n==24: np.savez_compressed('example.npz',**take(y,slice(0,8)))
    out=reconstruct(y,rg_max=rg)
    np.savez_compressed('predictions_%d.npz'%n,**out)
    R,x,ok=out['R'],out['t'],out['valid']
    B,P,_=prior(y); raw=out['raw_R'],out['raw_t']
    # Score every candidate, including abstentions, before reporting conditional metrics.
    f=fape(R,x,T,t);g=fape(*raw,T,t);h=fape(B,P,T,t)
    assert np.allclose(f,[vf.fape_loss(*z) for z in zip(R,x,T,t)])
    verified=np.array([gate(R[i],x[i],take(y,i),.9,rg)['valid'] for i in range(b)])
    assert np.array_equal(verified,ok)
    raw_ok=sum(gate(raw[0][i],raw[1][i],take(y,i),.9,rg)['valid'] for i in range(b))
    rms=np.array([vf.kabsch_so3(a,c)[2] for a,c in zip(x,t)])
    err=norm(log(tr(R)@T))[:,:,0].mean(1)*180/np.pi
    acc=(out['mode_probs'].argmax(-1)==modes(T)).mean(1)
    result=dict(split=tag,count=b,n=n,passed=int(ok.sum()),raw_passed=int(raw_ok),prior_fape=h.mean(),
                raw_fape=g.mean(),projected_fape=f.mean(),median_fape=np.median(f),
                accepted_fape=f[ok].mean() if ok.any() else None,
                mean_aligned_rmsd=rms.mean(),mean_frame_error_degrees=err.mean(),
                mode_accuracy=acc.mean(),bridge_fape=validate(weights('selected.npz'),d),
                bridge_initial=validate(init(np.random.default_rng(20261221)),d))
    with open('scores_%d.csv'%n,'w') as stream:
        w=csv.writer(stream);w.writerow('index valid baseline_fape raw_fape candidate_fape rmsd degrees mode_accuracy rank residual'.split())
        w.writerows(zip(range(b),ok,h,g,f,rms,err,acc,out['rank'],out['residual']))
    Path('metrics_%d.json'%n).write_text(json.dumps(result,indent=2))
    print(result,flush=True)
if __name__=='__main__':
    if 'test' in sys.argv: summarize('test_ood_long_n40',6.2)
    else:summarize('val_stage2_n24',None)
