"""Conditional SE(3) endpoint and velocity model. Only NumPy is required."""
import numpy as np
from verifier import delta_rotation_xzx, OMEGA_BASINS
from pathlib import Path
def tr(x): return x.swapaxes(-1,-2)
def mv(r,v): return (r@v[...,None])[...,0]
def norm(x): return np.sqrt((x*x).sum(-1,keepdims=True))
def center(x): return x-x.mean(1,keepdims=True)
def skew(x):
    a,b,c=np.moveaxis(x,-1,0); z=a*0
    return np.stack([z,-c,b,c,z,-a,-b,a,z],-1).reshape(x.shape+(3,))
def exp(w,jac=False):
    a=norm(w)[...,None]; K=skew(w); K2=K@K
    u=np.sinc(a/np.pi); v=0.5*np.sinc(a/(2*np.pi))**2
    R=np.eye(3)+u*K+v*K2
    if jac: # transpose of right Jacobian
        return R,np.eye(3)+v*K+np.where(a<1e-4,1/6,(1-u)/np.maximum(a*a,1e-16))*K2
    return R
def log(A):
    m=(A-tr(A))*.5
    w=m[...,[2,0,1],[1,2,0]]
    c=(np.trace(A,axis1=-2,axis2=-1)[...,None]-1)*.5
    sn=norm(w); theta=np.arctan2(sn,c)
    result=w*(theta/np.maximum(sn,1e-14))
    near=(c[...,0]<0)&(sn[...,0]<1e-5)
    if near.any():
        _,v=np.linalg.eigh((A+tr(A))[near]); ax=v[...,-1]
        result[near]=ax*theta[near]*np.where((ax*w[near]).sum(-1,keepdims=True)<0,-1,1)
    return result
def noise(rng,b,n):
    q=rng.normal(size=(b,n,4)); q/=norm(q)
    K=skew(q[...,1:])
    return np.eye(3)+2*(q[...,0,None,None]*K+K@K),center(rng.normal(size=(b,n,3)))
def bridge(rng,R,t,s):
    Q,z=noise(rng,*t.shape[:2]); w=log(tr(Q)@R)
    return Q@exp(w*s), z+s*(t-z), w,t-z
def load(path):
    with np.load(path,allow_pickle=False) as f:
        return {k:f[k].astype(float) if f[k].dtype.kind=='f' else f[k] for k in f if f[k].ndim and k in ('R','t','dist_mask','dist_obs','dist_min','dist_max','anchor_mask','cycle_edges','cycle_rel_R','cycle_rel_t','cycle_valid')}
def take(data,ids): return {k:v[ids] for k,v in data.items()}
def observe(d):
    a=d['anchor_mask'].astype(bool)
    y={k:d[k] for k in d if k not in ('R','t')}
    y['Ra']=np.where(a[...,None,None],d['R'],0)
    y['ta']=np.where(a[...,None],d['t'],0)
    return y
H=delta_rotation_xzx(-1.05,-.8)
def prior(y):
    # Extrapolate the dominant motif from the closest observed frame.
    A=y['anchor_mask'].astype(bool); b,n=A.shape
    assert A.any(1).all()
    i=np.arange(n); off=i[:,None]-i
    j=np.where(A[:,None,:],abs(off),n+1).argmin(2)
    d=i[None]-j; ix=np.arange(b)[:,None],j
    B=np.eye(4); B[:3,:3]=H;B[0,3]=1.
    T=np.array([np.linalg.matrix_power(B,int(k)) for k in range(1-n,n)])[d+n-1]
    F=y['Ra'][ix]; P=y['ta'][ix]+mv(F,T[...,:3,3])
    return F@T[...,:3,:3],P,d
def diff(x): return x[:,None,:,:]-x[:,:,None,:]
def local(R,x): return diff(x)@R
def fape(R,x,T,t): return np.minimum(10,norm(local(R,x)-local(T,t))).mean((1,2,3))
def features(R,x,y,s):
    b,n=x.shape[:2]; i=np.arange(n); rel=i[None,:]-i[:,None]
    a=y['anchor_mask'][...,None].astype(float)
    F,P,d=prior(y)
    # All points use the same centroid gauge. Anchor translations are centered with the input.
    cen=x.mean(1,keepdims=True); xc=x-cen; P=P-cen
    u=1-s
    sx=np.broadcast_to(s,(b,n,1)); rt=tr(R)
    # Conditional Gaussian reference velocity in the zero-centroid subspace.
    mu=center(P); v0=mu+(4*s-u)/(4*s*s+u*u)*(xc-s*mu)
    X=[a,sx,np.sin(np.pi*sx),np.cos(np.pi*sx),d[...,None]/8,np.minimum(abs(d[...,None])/5,2),
       mv(rt,xc)/4,mv(rt,mu)/4,mv(rt,v0)/3,mv(rt,xc-s*mu)/2,log(rt@F),(rt@F).reshape(b,n,9)]
    # Ordered local frame context and noisy partial distances
    D=y['dist_obs']; M=y['dist_mask'].astype(float)
    for j in (-2,-1,1,2):
        k=np.clip(i+j,0,n-1)
        RR=rt@R[:,k]; step=x[:,k]-x
        X.extend([mv(rt,step),norm(step),RR.reshape(b,n,9),log(RR@np.linalg.matrix_power(H,-j)),
                  a[:,k],M[:,i,k,None],D[:,i,k,None]/2])
    # Two point-attention heads with learned invariant pair biases.
    logits=[]; values=[]
    for sign in (1,-1):
        query=x+sign*.45*R[...,0]; key=x-sign*.4*R[...,0]
        sq=((key[:,None]-query[:,:,None])**2).sum(-1)
        basis=np.stack([np.broadcast_to(-abs(rel),sq.shape),np.broadcast_to(sign*np.sign(rel),sq.shape),
                        -sq/8,M,M*(np.sqrt(sq+1e-8)-D)/3,np.broadcast_to(tr(a),sq.shape),
                        -M*D/4],-1)
        logits.append(basis)
        values.append(np.concatenate([xc,R[...,0],R[...,1]],-1))
    return np.concatenate(X,-1),logits,values,v0,xc
def softmax(z):
    e=np.exp(z-z.max(-1,keepdims=True)); return e/e.sum(-1,keepdims=True)
def init(rng,width=128):
    p={'pair':np.array([[.7,1.,.4,.6,0.,.4,0.],[.35,1.,.35,.4,0.,.2,0.]])}
    sizes=[1+1+1+1+1+1+3*5+9+4*19+18,width,width,width,6]
    for j,(a,b) in enumerate(zip(sizes,sizes[1:])):
        p['W'+str(j)]=rng.normal(size=(a,b))*(1.15 if j<3 else .05)/np.sqrt(a)
        p['b'+str(j)]=np.zeros(b)
    return p
def forward(p,R,x,y,s):
    b,n=x.shape[:2]
    h,B,V,v0,xc=features(R,x,y,s); att=[]; xs=[h]
    for w,z,v in zip(p['pair'],B,V):
        A=softmax(z@w-50*np.eye(n))
        val=(A@v).reshape(b,n,3,3); val[:,:,0]-=xc
        xs.append((val@R).reshape(b,n,9));att.append((z,v,A))
    h=np.concatenate(xs,-1).reshape(b*n,-1); cache=[]
    for j in range(4):
        W=p['W'+str(j)]
        t=h@W+p['b'+str(j)]
        cache.append((h,t))
        h=np.tanh(t) if j<3 else t
    out=h.reshape(b,n,6)
    v=center(v0+mv(R,out[...,:3])); w=out[...,3:]
    delta,J=exp((1-s)*w,True)
    return R@delta,x+(1-s)*v,w,v,(cache,att,J,R)
def backward(p,ctx,dv,dw):
    cache,att,J,R=ctx; b,n=dv.shape[:2]; grad={}
    g=np.concatenate([mv(tr(R),center(dv)),dw],-1).reshape(b*n,6)
    for j in reversed(range(4)):
        h,t=cache[j]
        if j<3: g*=1-np.tanh(t)**2
        grad['W'+str(j)]=h.T@g;grad['b'+str(j)]=g.sum(0)
        g=g@p['W'+str(j)].T
    gp=[]
    for j,(z,v,A) in enumerate(att):
        dloc=g[:,g.shape[1]-18+9*j:g.shape[1]-9+9*j].reshape(b,n,3,3)
        da=(dloc@tr(R)).reshape(b,n,9)@tr(v)
        dl=A*(da-(A*da).sum(-1,keepdims=True))
        gp.append(np.einsum('bij,bijk->k',dl,z))
    grad['pair']=np.stack(gp)
    return grad

def sample(p,y,rng,steps=24):
    """Integrate from independent centered Gaussian and Haar noise in the supplied gauge."""
    b,n=y['anchor_mask'].shape
    Q,z=noise(rng,b,n)
    for j in range(steps):
        s=np.full((b,1,1),j/steps)
        _,_,w,v,_=forward(p,Q,z,y,s)
        Q=Q@exp(w/steps);z=center(z+v/steps)
    return Q,z
def weights(path):
    with np.load(path,allow_pickle=False) as f: return dict(f)
