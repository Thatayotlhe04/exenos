"""Build a no-network ORBIT chat reader from the verified DeepScience checkpoint."""
from pathlib import Path
import csv, json, hashlib, subprocess, sys
here=Path(__file__).resolve().parent
root=here.parent
subprocess.run([sys.executable, 'audit_orbit.py'],cwd=root,check=True)
data={}
def read(path):
    raw=(root/path).read_bytes()
    data.setdefault('hashes',{})[path]=hashlib.sha256(raw).hexdigest()
    return raw.decode()
data['model']=json.loads(read('orbit.json'))
data['cases']={}
data['draws']=[]
for n in [24,40]:
    name=str(n)
    def records(file):return list(csv.DictReader(read('se3/'+file+'.csv').splitlines()))
    rows=records('axioms_'+name)
    primary=records(f'benchmark_{n}_learned')
    other=records(f'benchmark_{n}_fixed')
    assert len(rows)==len(primary)==len(other)=={24:150,40:100}[n]
    cases=[]
    for i,(r,a,b) in enumerate(zip(rows,primary,other)):
        assert r['index']==a['index']==b['index']==str(i) and a['valid']==r['valid']
        failures=[key for key in list(r)[2:19] if int(r[key])]
        assert bool(failures)==(r['valid']=='0')
        cases.append([int(a['valid']),int(b['valid']),int(a['iterations']),int(b['iterations']),failures,float(r['fape']),int(r['pairs'])])
    data['cases'][name]=cases
for r in csv.DictReader(read('se3/proposals.csv').splitlines()):
    assert int(r['condition'])*4+int(r['draw'])==len(data['draws'])
    data['draws'].append(int(r['passed']))
for file in ['cap32','diversity','generalization','faults']:
    data[file]=json.loads(read('se3/'+file+'.json'))
read('se3/AUDIT.md')
enc=json.dumps(data,separators=(',',':')).replace('<','\\u003c')
out=(here/'shell.html').read_text().replace('/*DATA*/',enc)
for js in ['answers','ui']:
    out=out.replace('/*'+js+'*/',(here/(js+'.js')).read_text())
assert not any(t in out for t in ('/*DATA*/','/*answers*/','/*ui*/'))
(here/'ORBIT.html').write_text(out)
print('ORBIT.html',len(out.encode()),'bytes')
