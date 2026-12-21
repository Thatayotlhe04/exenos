"""Projection in internal coordinates, with an independent strict acceptance test."""
from geo import *
import verifier as vf
centers=np.array([r[:2] for r in OMEGA_BASINS]); radii=np.array([r[2:4] for r in OMEGA_BASINS])
bases=np.stack([delta_rotation_xzx(*c) for c in centers])
def modes(R):
    E=tr(R[...,:-1,:,:])@R[...,1:,:,:]
    return ((E[...,None,:,:]-bases)**2).sum((-1,-2)).argmin(-1)
def kinematics(F,q):
    a,b=q.T; ca,sa,cb,sb=np.cos(a),np.sin(a),np.cos(b),np.sin(b)
    c,s=np.cos(1.25),np.sin(1.25)
    U=np.stack([a*0+c,-s*cb,s*sb,ca*s,ca*c*cb-sa*sb,-ca*c*sb-sa*cb,sa*s,sa*c*cb+ca*sb,-sa*c*sb+ca*cb],1).reshape(-1,3,3)
    R=np.empty((len(q)+1,3,3));R[0]=F
    for i,u in enumerate(U): R[i+1]=R[i]@u
    x=np.zeros((len(R),3)); x[1:]=np.cumsum(R[:-1,:,0],0);x-=x.mean(0)
    return R,x
def gate(R,x,y,r_excl=.9,rg_max=None):
    active=y['cycle_valid'].astype(bool)
    result=vf.verify_configuration(R,x,r_excl=r_excl,rg_max=rg_max,
        **{k:y[k] for k in ('dist_mask','dist_min','dist_max')},
        **{k:y[k][active] for k in ('cycle_edges','cycle_rel_R','cycle_rel_t')})
    a=y['anchor_mask'].astype(bool)
    result['checks']['anchor']=bool(np.max(norm(x[a]-y['ta'][a]))<1e-3 and np.max(norm(log(tr(R[a])@y['Ra'][a])))<1e-3)
    result['valid']=all(result['checks'].values())
    return result
def project(y,ids,r_excl=.9,rg_max=None,iters=38):
    # Solve for phi,psi using the Jacobian of a serial chain. No target frames are available here.
    n=len(ids)+1; a=y['anchor_mask'].astype(bool); assert a[0]
    F=y['Ra'][0]; u,_,v=np.linalg.svd(F); F=u@v
    cen=centers[ids];rad=radii[ids]; q=cen.copy()
    good=y['cycle_valid'].astype(bool)
    i,j=y['cycle_edges'][good].T
    Rc=y['cycle_rel_R'][good];tc=y['cycle_rel_t'][good]
    ia=np.flatnonzero(a)
    I,J=np.triu_indices(n,1)
    lo=np.maximum(y['dist_min'][I,J],(J-I>2)*r_excl)
    hi=np.where(y['dist_mask'][I,J],y['dist_max'][I,J],np.inf)
    active=(np.arange(n)[:,None]>np.arange(n-1).repeat(2))[...,None]
    damp=.003; best=np.inf
    for it in range(iters):
        R,x=kinematics(F,q)
        # Each angle rotates the downstream chain about the preceding or following x-axis.
        axis=np.stack([R[:-1,:,0],R[1:,:,0]],1).reshape(-1,3)
        om=axis[None]*active
        dx=np.cross(om,x[:,None]-x[1:].repeat(2,axis=0)[None])
        dx-=dx.mean(0)
        dr=skew(om)@R[:,None]
        residual=[];jac=[]
        def add(e,g):
            residual.append(e.ravel());jac.append(np.moveaxis(g,1,-1).reshape(-1,q.size))
        add(x[ia]-y['ta'][ia],dx[ia])
        add(R[ia]-y['Ra'][ia],dr[ia])
        add(x[i]-x[j]-mv(R[j],tc), dx[i]-dx[j]-mv(dr[j],tc[:,None]))
        add(R[i]-R[j]@Rc, dr[i]-dr[j]@Rc[:,None])
        z=x[I]-x[J]; dist=norm(z)[:,0]
        diffd=dist-np.clip(dist,lo,hi); k=abs(diffd)>1.e-7
        if k.any():
            add(diffd[k],np.einsum('ij,ikj->ik',z[k]/dist[k,None],dx[I[k]]-dx[J[k]]))
        if rg_max is not None:
            rg=np.sqrt((x*x).sum()/n)
            if rg>rg_max: add(np.array([rg-rg_max]),np.einsum('ij,ipj->p',x,dx)[None]/(n*rg))
        rel=(q-cen)/rad; a_norm=norm(rel)[:,0]
        outside=a_norm>.998
        if outside.any():
            idx=np.flatnonzero(outside)
            gmat=np.zeros((len(idx),q.size))
            gmat[np.arange(len(idx))[:,None],idx[:,None]*2+np.arange(2)]=rel[idx]/a_norm[idx,None]/rad[idx]
            add(a_norm[idx]-.998,gmat)
        e=np.concatenate(residual); G=np.concatenate(jac)
        value=e@e
        if value<=best:
            if value<best: damp=max(1.e-7,damp*.48)
            best=value; saved=(R,x,value); base=q.copy()
            if best<1e-7: break
        else:
            damp*=5
            if damp>1e4:break
            q=base.copy();continue
        mat=G.T@G+damp*np.eye(q.size)
        delta=np.linalg.solve(mat,-G.T@e).reshape(q.shape)
        q=q+delta/max(1,norm(delta).max()/.20)
    return saved
