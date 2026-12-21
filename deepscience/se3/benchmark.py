"""Replay run 01 exactly, with observer hooks inside a memory-only function copy."""
from common import *
import inspect
def instrument():
    src=inspect.getsource(project.project)
    assert src.count('value=e@e')==src.count('return saved')==1
    src=src.replace('value=e@e','value=e@e\n        if it==0: start=value; initial_hits=len(collisions(x))')
    src=src.replace('return saved',"""return (*saved,start,initial_hits,it+1,
        'numerical' if not np.isfinite(value) else 'tolerance' if best<1e-7 else
        'damping_limit' if damp>1e4 else 'iteration_cap')""")
    scope=dict(vars(project),collisions=collisions)
    exec(src,scope)
    return scope['project']
probe=instrument()
def fixed(n,index):
    # Constant dominant-basin start, then 15 independent persistent paths.
    yield np.zeros(n-1,dtype=int)
    rng=np.random.default_rng([104729,n,index])
    for _ in range(15):
        path=[]
        while len(path)<n-1:
            k=rng.choice(3,p=[.70,.17,.13])
            path.extend([k]*int(rng.integers(2,6) if k==2 else rng.integers(4,10)))
        yield np.asarray(path[:n-1])
def compare(y,starts,rg,cap=65):
    best=np.inf;steps=0;missed=0;exit_counts=dict(tolerance=0,damping_limit=0,iteration_cap=0,numerical=0)
    for rank,ids in enumerate(starts,1):
        R,x,cost,pre,hits,it,stop=probe(y,ids,.9,rg,iters=cap)
        steps+=it;exit_counts[stop]+=1
        if rank==1: initial=pre;clashes=hits
        ok=project.gate(R,x,y,.9,rg)['valid']
        if cost<best:
            best=cost;winner=rank;status=stop;valid=ok
            if valid:break
        elif ok:missed+=1
    return dict(valid=int(valid),winner=winner,starts=rank,iterations=steps,pre=initial,
        collisions=clashes,cost=best,exit=status,skipped_passes=missed,**exit_counts)
def summary(rows):
    ok=[r for r in rows if r['valid']]
    def stat(key,items):
        a=[r[key] for r in items]
        return [float(np.mean(a)),float(np.median(a))] if a else None
    return dict(count=len(rows),passes=len(ok),pre_mean_median=stat('pre',rows),
        iterations_mean_median=stat('iterations',rows),success_iterations_mean_median=stat('iterations',ok),
        total_iterations=sum(r['iterations'] for r in rows),collisions=sum(r['collisions'] for r in rows),
        ignored_valid=sum(r['skipped_passes'] for r in rows),
        failed_winner_exit={k:sum(r['exit']==k and not r['valid'] for r in rows)
            for k in ['iteration_cap','damping_limit','numerical','tolerance']})
def run(n,method):
    d,y,out,rg=split(n);rows=[]
    for i,prob in enumerate(out['mode_probs']):
        cond=geo.take(y,i)
        starts=infer.beam(np.log(np.maximum(prob,1e-14)),16) if method=='learned' else fixed(n,i)
        row=compare(cond,starts,rg)
        if method=='learned':
            assert row['valid']==out['valid'][i] and row['winner']==out['rank'][i] and np.isclose(row['cost'],out['residual'][i],rtol=1e-7,atol=1e-10),i
        rows.append(dict(index=i,**row))
    name=f'benchmark_{n}_{method}'
    table(name,rows);write(name,summary(rows));print(name,summary(rows),flush=True)
if __name__=='__main__':
    for n in [24,40]:
        for method in (sys.argv[1:] or ['learned','fixed']):run(n,method)
    integrity()
