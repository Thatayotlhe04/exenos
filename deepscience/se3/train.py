from geo import *
import json,time,sys
DATA=Path('../se3_manifold_pkg/data')
def loss_grad(p,d,br,s,alpha=.12,teacher=None):
    Q,z,wt,vt=br; T,t=d['R'],d['t']; u=1-s
    y=observe(d);R,x,w,v,ctx=forward(p,Q,z,y,s)
    b,n=x.shape[:2]; m=b*n
    # dR = R [dtheta]x. Backpropagate body torques through Exp.
    l=local(R,x); err=l-local(T,t); r=norm(err)
    g=err/np.maximum(r,1e-9)*(r<10)/(m*n)
    tau=np.cross(g,l).sum(2)
    gx=g@tr(R); dx=gx.sum(1)-gx.sum(2)
    e=log(tr(R)@T)
    tau-=.6*e/m
    dv=.5*(v-vt)/m; dw=.35*(w-wt)/m
    loss=np.minimum(10,r).mean()+.3*(e**2).sum()/m+.25*((v-vt)**2).sum()/m+.175*((w-wt)**2).sum()/m
    dist=norm(diff(x)); sep=abs(np.arange(n)[:,None]-np.arange(n))
    skip=(sep>2)[None,:,:,None]; edge=(sep==1)[None,:,:,None]
    short=.85 if n==12 else .90
    residual=edge*(dist-1)+skip*np.minimum(dist-short,0)
    loss+=alpha*(residual**2).sum()/(2*m)
    pair=alpha*residual*diff(x)/np.maximum(dist,1e-9)/m
    dx+=pair.sum(1)-pair.sum(2)
    if teacher is not None:
        _,_,w0,v0,_=forward(teacher,Q,z,y,s)
        # Equal unit-covariance Gaussian velocity kernels: conditional KL.
        loss+=.1*(((w-w0)**2+(v-v0)**2).sum()/m)
        dw+=.2*(w-w0)/m;dv+=.2*(v-v0)/m
    dv+=dx*u;dw+=u*mv(ctx[2],tau)
    return loss,backward(p,ctx,dv,dw)
class Adam:
    def __init__(self,p):
        self.a={k:0 for k in p};self.b=self.a.copy();self.i=0
    def step(self,p,g,lr):
        self.i+=1; i=self.i; scale=max(1,np.sqrt(sum((v*v).sum() for v in g.values()))/3)
        assert np.isfinite(scale)
        for k,v in g.items():
            v=v/scale; self.a[k]=.9*self.a[k]+.1*v;self.b[k]=.999*self.b[k]+.001*v*v
            p[k]-=lr*(self.a[k]/(1-.9**i))/(np.sqrt(self.b[k]/(1-.999**i))+1e-8)
def validate(p,d):
    rng=np.random.default_rng(501); vals=[]
    for i in range(0,len(d['R']),15):
        dd=take(d,slice(i,i+15)); T,t=dd['R'],dd['t']
        s=np.resize([.0,.25,.50,.75,.9],(len(t),1,1))
        Q,z,_,_=bridge(rng,T,t,s)
        R,x,*_=forward(p,Q,z,observe(dd),s)
        vals.extend(fape(R,x,T,t))
    return float(np.mean(vals))
def check():
    rng=np.random.default_rng(71);p=init(rng)
    d=take(load(DATA/'train_stage1_short.npz'),slice(0,3));s=np.array([.1,.5,.8])[:,None,None]
    br=bridge(rng,d['R'],d['t'],s); L,g=loss_grad(p,d,br,s)
    for k,x in p.items():
        a=rng.normal(size=x.shape);a/=np.linalg.norm(a);h=1e-5
        vals=[loss_grad({**p,k:x+j*h*a},d,br,s)[0] for j in (-1,1)]
        fd=(vals[1]-vals[0])/(2*h); ref=(g[k]*a).sum()
        print(k,fd,ref)
        assert abs(fd-ref)<1.e-6
def main(epochs=(24,42,48)):
    start=time.time();rng=np.random.default_rng(20261221)
    p=init(rng); opt=Adam(p);val=load(DATA/'val_stage2_n24.npz')
    best=1e10; history=[];print('params',sum(x.size for x in p.values()),'initial',validate(p,val),flush=True)
    for stage,ne in enumerate(epochs,1):
        d=load(next(DATA.glob('train_stage%d_*.npz'%stage))); m=len(d['R'])
        for epoch in range(1,ne+1):
            ids=rng.permutation(m); ls=[]
            for i in range(0,m,16):
                dd=take(d,ids[i:i+16]); T,t=dd['R'],dd['t']
                s=rng.uniform(0,.999,(len(T),1,1))
                br=bridge(rng,T,t,s)
                L,g=loss_grad(p,dd,br,s,alpha=[.04,.12,.22][stage-1])
                ls.append(L)
                opt.step(p,g,[.002,.0015,.00085][stage-1]*(1-.8*(epoch/ne)**2))
            score=validate(p,val)
            row=dict(stage=stage,epoch=epoch,step=opt.i,loss=float(np.mean(ls)),val_fape=score,seconds=round(time.time()-start,2))
            history.append(row)
            if stage==3 and score<best:
                best=score; np.savez('phase1.npz',**p)
            if epoch==1 or epoch%4==0 or epoch==ne: print(row,flush=True)
            Path('history.json').write_text(json.dumps(history,indent=1))
        np.savez('stage%d.npz'%stage,**p)
if __name__=='__main__':
    check()
    if 'check' not in sys.argv: main()
