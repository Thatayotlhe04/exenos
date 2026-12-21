from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit
root = Path(__file__).resolve().parents[1] / 'public'
class Parser(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids=set()
        self.links=[]
        self.feed(path.read_text())
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if tag == 'form':
            assert attrs.get('method')=='post' and attrs.get('action')=='/api/workspace'
        if 'id' in attrs:
            assert attrs['id'] not in self.ids, attrs['id']
            self.ids.add(attrs['id'])
        for key in ('src','href'):
            if key in attrs: self.links.append(attrs[key])
pages={f.stem:Parser(f) for f in root.glob('*.html')}
assert len(pages)==11 and 'orbit' in pages
assert '/orbit' in pages['index'].links and '/orbit' in pages['workspace'].links
assert '/workspace' in pages['orbit'].links
for name, page in pages.items():
    for link in page.links:
        u=urlsplit(link)
        if u.scheme in ('https','mailto'): continue
        dest=(u.path.lstrip('/') or 'index') if u.path else name
        if dest=='./':dest='index'
        assert dest in pages or (root/dest).is_file(),(name,dest)
        if u.fragment: assert u.fragment in pages[dest].ids
    html=(root/(name+'.html')).read_text()
    for unwanted in ['Back to top','© 2026','Built in Botswana','Gather the evidence','id="expand"','id="tourText"']:
        assert unwanted not in html,unwanted
for css in root.glob('*.css'):
    s=css.read_text()
    assert s.count('{')==s.count('}'),css.name
print('Validated eleven pages, links, IDs, stylesheets and obsolete UI removal.')
import json
config=json.loads((root.parent/'vercel.json').read_text())
policy={item['source']:h['value'] for item in config['headers'] for h in item['headers'] if h['key']=='Content-Security-Policy'}
assert len(policy)==2
for path,value in policy.items():
    assert "'unsafe-inline'" not in value and "'unsafe-eval'" not in value
    if path!='/readers/worker.min.js':
        assert "'wasm-unsafe-eval'" not in value
for page in root.glob('*.html'):
    assert 'style="' not in page.read_text()
assert 'readAsDataURL' not in (root/'workspace.js').read_text()
assert 'data:encoded' not in (root/'workspace.js').read_text()
print('Workspace upload and page policy checks passed.')
