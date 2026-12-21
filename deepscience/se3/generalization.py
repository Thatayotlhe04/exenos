"""Length-matched training and validation error under identical noise schedules."""
from common import *
import train,decoder,phase2
def run():
    net=geo.weights(MD/'selected.npz');head=geo.weights(MD/'decoder.npz')
    report={}
    for name in ('train_stage2_motifs','val_stage2_n24'):
        d=geo.load(DATA/(name+'.npz'))
        rng=np.random.default_rng(91213)
        losses=[];errors=[]
        for i in range(0,len(d['t']),16):
            part=geo.take(d,slice(i,i+16))
            s=rng.uniform(.001,.999,(len(part['t']),1,1))
            br=geo.bridge(rng,part['R'],part['t'],s)
            loss,_=train.loss_grad(net,part,br,s,alpha=.15)
            losses.extend([loss]*len(s))
        X,Y=decoder.build(d,net,np.random.default_rng(81215))
        pr=decoder.predict(head,X)[0]
        report[name]=dict(loss=np.mean(losses),fape=train.validate(net,d),
            decoder_nll=-np.log(pr[np.arange(len(Y)),Y]).mean(),decoder_accuracy=(pr.argmax(1)==Y).mean())
    print(report);write('generalization',report);integrity()
if __name__=='__main__':run()
