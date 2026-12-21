"""Standalone scalar counterexample and read-only audit summary. Standard library only.
Run python3 check.py path/to/deepscience/se3 in a fresh output directory.
Only saved CSV and JSON summaries are read. No model code or data arrays are loaded.
"""
from pathlib import Path
from math import sqrt, log, isclose
import json, sys, csv, hashlib

def ensure(ok,why):
    if not ok: raise AssertionError(why)

def read_audit(base):
    hashes={}
    def read(name):
        data=(base/name).read_bytes()
        hashes[name]=hashlib.sha256(data).hexdigest()
        return data.decode()
    def rows(name):return list(csv.DictReader(read(name).splitlines()))
    out={}
    for n,count in ((24,150),(40,100)):
        arms=[]
        for arm in ('learned','fixed'):
            data=rows(f'benchmark_{n}_{arm}.csv')
            ensure([int(r['index']) for r in data]==list(range(count)),'case order')
            ensure(all(1<=int(r['starts'])<=16 and 0<int(r['iterations'])<=65*int(r['starts']) and r['valid'] in ('0','1') for r in data),'budget')
            arms.append([int(r['valid']) for r in data])
        true,ctrl=arms
        out[str(n)]=dict(n=count,passes=sum(true),control=sum(ctrl),
            learned_only=sum(a>b for a,b in zip(true,ctrl)),control_only=sum(a<b for a,b in zip(true,ctrl)))
    p=rows('proposals.csv')
    ensure(sorted((int(r['condition']),int(r['draw'])) for r in p)==[(i,j) for i in range(240) for j in range(4)],'proposal inventory')
    div=json.loads(read('diversity.json'))
    kept=[r for r in p if int(r['passed'])==1]
    ensure(len({r['condition'] for r in kept})==div['retained']['chains'],'conditions')
    for k,subset in [('proposed',p),('accepted',kept)]:
        ensure(len(subset)==div[k]['chains'],'count')
        ensure([sum(int(r[f]) for r in subset) for f in ('helical','planar','minor')]==div[k]['link_counts'],'composition')
    for k in ('train24','proposed','accepted','retained'):
        group=div[k];counts=group['link_counts'];total=sum(counts)
        ensure(total==23*group['chains'],'link count')
        entropy=-sum((v/total)*log(v/total) for v in counts if v)
        ensure(isclose(entropy,group['entropy_nats'],abs_tol=1e-12),'entropy')
        out[k]=dict(chains=group['chains'],entropy=entropy,link_counts=counts,helical=counts[0]/total,paths=group['unique_mode_strings'])
    out['entropy_drop_relative_to_train24']=1-out['retained']['entropy']/out['train24']['entropy']
    out['faults']=json.loads(read('faults.json'))
    ensure(len(out['faults'])==8 and all(v==20 for v in out['faults'].values()),'fault inventory')
    out['sha256']=hashes
    return out

def double_well(a,x):
    return (x*x-1)**2+(1-2*a*a*(3-2*a))*x

def minima(a):
    # The derivative is strictly increasing on each outer interval.
    tilt=1-2*a*a*(3-2*a)
    def root(lo,hi):
        def deriv(x):return 4*x*(x*x-1)+tilt
        ensure(deriv(lo)<0<deriv(hi),'bracket')
        for _ in range(62):
            mid=(lo+hi)/2
            if deriv(mid)<0:lo=mid
            else:hi=mid
        x=(lo+hi)/2
        ensure(abs(deriv(x))<1e-12 and 12*x*x>4,'outer root')
        return x
    return root(-2,-1/sqrt(3)),root(1/sqrt(3),2)

def study():
    rows=[];stats=[]
    for steps in (10,20,100):
        for sign in (1,-1):
            order=range(steps+1) if sign==1 else range(steps,-1,-1)
            for control in (False,True):
                kind='quadratic' if control else 'quartic'
                start=0 if sign==1 else 1
                x=(-1 if sign==1 else 1) if control else minima(start)[start]
                local=[]
                for i in order:
                    a=i/steps;tilt=1-2*a*a*(3-2*a)
                    if control:
                        best=-tilt
                        for _ in range(600):x-=.05*2*(x+tilt)
                        gap=(x+tilt)**2;grad=2*(x+tilt)
                    else:
                        left,right=minima(a)
                        best=min((left,right),key=lambda z:double_well(a,z))
                        for _ in range(600):x-=.05*(4*x*(x*x-1)+tilt)
                        gap=double_well(a,x)-double_well(a,best)
                        grad=4*x*(x*x-1)+tilt
                        ensure(abs(x-(left if sign==1 else right))<1e-10,'branch')
                    ensure(abs(grad)<1e-10 and gap>=-1e-12,'convergence')
                    local.append(dict(objective=kind,steps=steps,direction=sign,alpha=a,x=x,reference_x=best,
                                      abs_gradient=abs(grad),gap=max(0,gap)))
                rows.extend(local)
                misses=sum(r['gap']>1e-9 for r in local)
                ensure(misses==(0 if control else steps//2),'global gap count')
                stats.append(dict(objective=kind,steps=steps,direction=sign,misses=misses,final_gap=local[-1]['gap'],max_gradient=max(r['abs_gradient'] for r in local)))
    return rows,stats

if __name__=='__main__':
    a=read_audit(Path(sys.argv[1]))
    r,s=study()
    with open('trajectories.csv','w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(r[0]));w.writeheader();w.writerows(r)
    Path('evidence.json').write_text(json.dumps(dict(audit=a,checks=s),indent=2)+'\n')
    print(len(r),'scalar evaluations in',len(s),'traces')
    print(s[:2],a['24'],a['40'],a['entropy_drop_relative_to_train24'])
    print(r[10])
