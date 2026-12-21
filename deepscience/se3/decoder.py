"""Supervised basin decoder for use after conditional flow integration."""
from train import *
from project import *
from phase2 import pool
def design(y,Rs,xs):
    D=y['dist_obs'];b,n,_=D.shape;m=n-1; i=np.arange(m)
    ff=[]
    for k,mean,scale in [(3,2.2,.18),(4,3,.4),(5,3.5,.8),(6,4,.9)]:
        row=D.diagonal(k,axis1=1,axis2=2)
        a=(row>0).astype(float)
        std=(row-mean)/scale
        phi=np.stack([a,a*std.clip(-3,3),a*np.exp(-std**2),
                      a*np.exp(-((std+3)**2)),a*(std>1)],-1)
        ff.append(np.pad(phi,((0,0),(k//2,k-1-k//2),(0,0))))
    local=np.concatenate(ff,-1)
    # Predicted rotational transitions, with noise averaged over independent trajectories.
    RR=tr(Rs[:,:,:-1])@Rs[:,:,1:]
    proj=((RR[...,None,:,:]-bases)**2).sum((-1,-2))
    pred=np.concatenate([RR.mean(1).reshape(b,m,9),softmax(-proj).mean(1),proj.min(1)/4],-1)
    anchor=y['anchor_mask'].astype(float)
    i1=np.arange(n)
    index=np.where(anchor>0,i1,-1)
    L=np.maximum.accumulate(index,1)[:,:-1]
    U=np.minimum.accumulate(np.where(anchor>0,i1,n)[:,::-1],1)[:,::-1][:,1:]
    mask=U<n; U=U.clip(0,n-1)
    j=np.arange(b)[:,None]
    left=y['Ra'][j,L]; right=y['Ra'][j,U]
    interval=U-L
    apart=mv(tr(left),y['ta'][j,U]-y['ta'][j,L])
    feats=[(i-L)[...,None]/10,((U-i)*mask)[...,None]/10,mask[...,None],apart/6,
           (tr(left)@right).reshape(b,m,9),norm(apart)/np.maximum(1,interval[...,None])]
    features=[*feats]
    for z,w in [(local,5),(pred,2)]:
        z=np.pad(z,((0,0),(w,w),(0,0)))
        features.extend(z[:,k:k+m] for k in range(2*w+1))
    return np.concatenate(features,-1)
def predict(p,X):
    h=np.tanh(X@p['A']+p['a']);z=np.tanh(h@p['B']+p['b'])
    return softmax(z@p['C']+p['c']),h,z
def build(d,p,rng):
    blocks=[]
    for i in range(0,len(d['t']),8):
        dd=take(d,slice(i,i+8));y=observe(dd)
        blocks.append(design(y,*pool(p,y,rng)))
    X=np.concatenate(blocks)
    return X.reshape(-1,X.shape[-1]),modes(d['R']).ravel()
def train():
    rng=np.random.default_rng(6977);base=weights('selected.npz')
    pairs=[build(load(next(DATA.glob('train_stage%d_*.npz'%i))),base,rng) for i in (2,3)]
    X,Y=[np.concatenate(q) for q in zip(*pairs)]
    V,T=build(load(DATA/'val_stage2_n24.npz'),base,rng)
    print('data',X.shape,V.shape,flush=True)
    p={}
    for k,f,t in [('A',X.shape[-1],96),('B',96,48),('C',48,3)]:
        p[k]=rng.normal(size=(f,t))/np.sqrt(f);p[k.lower()]=np.zeros(t)
    opt=Adam(p);hist=[];best=np.inf
    for ep in range(32):
        ids=rng.permutation(len(X))
        for i in range(0,len(ids),128):
            idx=ids[i:i+128];x=X[idx];v=Y[idx]
            prob,h,z=predict(p,x)
            g=(prob-np.eye(3)[v])/len(idx)
            dz=(g@p['C'].T)*(1-z*z);dh=(dz@p['B'].T)*(1-h*h)
            grad=dict(C=z.T@g,c=g.sum(0),B=h.T@dz,b=dz.sum(0),A=x.T@dh,a=dh.sum(0))
            opt.step(p,grad,.002*(1-.8*ep/32))
        prob=predict(p,V)[0];ce=-np.log(prob[np.arange(len(T)),T]).mean()
        hist.append(dict(epoch=ep+1,nll=float(ce),accuracy=float((prob.argmax(1)==T).mean())))
        if ce<best:
            best=ce;np.savez('decoder.npz',**p)
        if ep%5==0: print(hist[-1],flush=True)
    Path('decoder_history.json').write_text(json.dumps(hist,indent=1))
if __name__=='__main__':train()
