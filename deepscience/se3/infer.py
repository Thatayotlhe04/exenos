"""Reconstruction from observations only. Rejected rows are diagnostic candidates."""
import argparse
from decoder import design,predict
from phase2 import pool
from project import *
HERE=Path(__file__).resolve().parent
def beam(logp,width):
    scores=np.zeros(1);hist=np.empty((1,0),int)
    for row in logp:
        new=(scores[:,None]+row).ravel()
        idx=np.argsort(-new)[:width]
        hist=np.column_stack([hist[idx//3],idx%3]);scores=new[idx]
    return hist
def solve(y,prob,r_excl=.9,rg_max=None,width=16):
    best=np.inf
    for rank,ids in enumerate(beam(np.log(np.maximum(prob,1e-14)),width),1):
        R,x,cost=project(y,ids,r_excl,rg_max,iters=65)
        if cost<best:
            best=cost;result=gate(R,x,y,r_excl,rg_max)
            out=(R,x,result['valid'],cost,rank)
            if result['valid']: break
    return out
def reconstruct(y,r_excl=.9,rg_max=None,width=16,seed=9182):
    rng=np.random.default_rng(seed)
    net=weights(HERE/'selected.npz');decoder=weights(HERE/'decoder.npz')
    rows=[]
    for start in range(0,len(y['anchor_mask']),8):
        yy=take(y,slice(start,start+8));Rs,xs=pool(net,yy,rng)
        pred=predict(decoder,design(yy,Rs,xs))[0]
        for i,pr in enumerate(pred):
            result=solve(take(yy,i),pr,r_excl,rg_max,width)
            rows.append((*result,Rs[i,0],xs[i,0],pr))
    return dict(zip(['R','t','valid','residual','rank','raw_R','raw_t','mode_probs'],map(np.asarray,zip(*rows))))
def main():
    q=argparse.ArgumentParser()
    q.add_argument('observations');q.add_argument('output')
    q.add_argument('--width',type=int,default=16);q.add_argument('--seed',type=int,default=9182)
    q.add_argument('--r-excl',type=float,default=.9);q.add_argument('--rg-max',type=float)
    a=q.parse_args()
    y=weights(a.observations)
    if not {'Ra','ta'}<=y.keys(): raise ValueError('Supply masked Ra and ta. See README.')
    if not np.all(y['anchor_mask'][:,0]): raise ValueError('Frame zero must be anchored')
    out=reconstruct(y,a.r_excl,a.rg_max,a.width,a.seed)
    np.savez_compressed(a.output,**out)
    print('Passed',int(out['valid'].sum()),'of',len(out['valid']),'. Treat invalid rows as abstentions.')
if __name__=='__main__':main()
