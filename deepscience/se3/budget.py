"""Independent N=32 paired cap diagnostic. No fitting and no test-set selection."""
from benchmark import *
import generator,phase2,decoder,train
def run():
    net=geo.weights(MD/'selected.npz');head=geo.weights(MD/'decoder.npz')
    raw,_=generator.generate_dataset(48,32,3,602913,.90,5.2)
    y=geo.observe({k:v.astype(float) if v.dtype.kind=='f' else v for k,v in raw.items() if v.ndim})
    rng=np.random.default_rng(9182);rows=[]
    for j in range(0,48,8):
        yy=geo.take(y,slice(j,j+8))
        probs=decoder.predict(head,decoder.design(yy,*phase2.pool(net,yy,rng)))[0]
        for i,prob in enumerate(probs):
            seq=infer.beam(np.log(np.maximum(prob,1e-14)),16)
            for cap in [65,130]:
                rows.append(dict(index=j+i,cap=cap,**compare(geo.take(yy,i),seq,5.2,cap)))
        print(j+8,flush=True)
    table('cap32',rows)
    res={str(c):summary([r for r in rows if r['cap']==c]) for c in (65,130)}
    res['gained']=sum(a['valid']<b['valid'] for a,b in zip(rows[::2],rows[1::2]))
    res['lost']=sum(a['valid']>b['valid'] for a,b in zip(rows[::2],rows[1::2]))
    write('cap32',res);print(res)
if __name__=='__main__':run();integrity()
