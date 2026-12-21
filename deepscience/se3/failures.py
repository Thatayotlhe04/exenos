"""Recompute constraint failures and separate per-chain failures from pair counts."""
from common import *
import decoder,phase2
def run(n):
    d,y,out,rg=split(n);rows=[];rng=np.random.default_rng(9182)
    net=geo.weights(MD/'selected.npz');head=geo.weights(MD/'decoder.npz')
    for j in range(0,len(out['valid']),8):
        yy=geo.take(y,slice(j,j+8));Rs,xs=phase2.pool(net,yy,rng)
        probs=decoder.predict(head,decoder.design(yy,Rs,xs))[0]
        np.testing.assert_allclose(probs,out['mode_probs'][j:j+8],atol=1e-9)
        for key,v in [('raw_R',Rs[:,0]),('raw_t',xs[:,0])]:
            np.testing.assert_allclose(v,out[key][j:j+8],atol=1e-8)
    for i,(R,t) in enumerate(zip(out['R'],out['t'])):
        c=geo.take(y,i);v=project.gate(R,t,c,.9,rg)
        assert v['valid']==out['valid'][i]
        m=v['metrics'];U=geo.tr(R[:-1])@R[1:]
        phi,bend,psi=np.array([vf.extract_xzx_angles(a) for a in U]).T
        a=c['anchor_mask'].astype(bool)
        gaps=collisions(t)
        signs=np.linalg.det(R)
        flags=dict(step=m['max_step_err']>1e-3,bend=m['max_theta_err']>1e-3,
            orthogonality=m['max_orth_err']>1e-4,reflection=(signs<0).any(),
            det_error=(abs(signs-1)>1e-4).any(),frame_alignment=m['max_frame_step_err']>1e-3,
            basin=not vf.in_omega_mask(phi,psi,margin=.001).all(),
            excluded=len(gaps)>0,local_3_4=(gaps<=4).any(),gap_5_6=((gaps>=5)&(gaps<=6)).any(),
            long_gt6=(gaps>6).any(),long_gt10=(gaps>10).any(),
            distance=not v['checks']['distance_intervals'],cycles=not v['checks']['cycle_holonomy'],
            compactness=not v['checks']['compactness_rg'],
            anchor_t=(geo.norm(t[a]-c['ta'][a])>=1e-3).any(),
            anchor_R=(geo.norm(geo.log(geo.tr(R[a])@c['Ra'][a]))>=1e-3).any())
        assert (not any(flags.values()))==v['valid']
        target=project.modes(d['R'][i])
        beam=infer.beam(np.log(np.maximum(out['mode_probs'][i],1e-14)),16)
        mismatch=(beam!=target).sum(1)
        rows.append(dict(index=i,valid=int(v['valid']),**{k:int(z) for k,z in flags.items()},
            min_mode_errors=int(min(mismatch)),top1_errors=mismatch[0],
            raw_pairs=len(collisions(out['raw_t'][i])),pairs=len(gaps),fape=vf.fape_loss(R,t,d['R'][i],d['t'][i]),**m))
    bad=[r for r in rows if not r['valid']]
    summary=dict(failed=len(bad),failures={k:sum(r[k] for r in rows) for k in flags},
        raw_collisions=sum(r['raw_pairs'] for r in rows),collisions=sum(r['pairs'] for r in rows),
        missing_target_path_failures=sum(r['min_mode_errors']>0 for r in bad),
        missing_target_path_passes=sum(r['min_mode_errors']>0 for r in rows if r['valid']),
        worst_orth=max(r['max_orth_err'] for r in rows),min_det=min(r['det_min'] for r in rows))
    table(f'axioms_{n}',rows);write(f'axioms_{n}',summary);print(summary)
def faults():
    f=geo.weights(DATA/'test_verifier_faults.npz');score={}
    for i,label in enumerate(f['fault_type']):
        active=f['cycle_valid'][i].astype(bool)
        res=vf.verify_configuration(f['R'][i].astype(float),f['t'][i].astype(float),r_excl=float(f['r_excl']),
          **{k:f[k][i] for k in ('dist_mask','dist_min','dist_max')},
          **{k:f[k][i][active] for k in ('cycle_edges','cycle_rel_R','cycle_rel_t')})
        assert res['valid']==bool(f['expected_valid'][i])
        score[str(label)]=score.get(str(label),0)+1
    assert sum(score.values())==160
    write('faults',score)
if __name__=='__main__':
    faults();run(24);run(40);integrity()
