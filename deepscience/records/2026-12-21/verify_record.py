"""Check this dated research record without writing into the checkout.

Run python3 verify_record.py in a copy of the records directory or in the
repository. The --baseline option also checks the frozen SE3 files.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
BASE = HERE.parent.parent / "se3"

def require(test, reason):
    if not test:
        raise ValueError(reason)

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def verify(check_baseline=False):
    manifest = json.loads((HERE / 'record_manifest.json').read_text())
    for name, entry in manifest['files'].items():
        require(Path(name).name == name, 'Unexpected path in manifest')
        source = HERE / name
        require(source.stat().st_size == entry['bytes'] and digest(source) == entry['sha256'],
                f'Changed record file {name}')
    if check_baseline:
        for name, entry in manifest['baseline_files'].items():
            require(Path(name).name == name, 'Unexpected baseline path')
            require(digest(BASE / name) == entry['sha256'], f'Baseline differs for {name}')
    inputs = json.loads((HERE / 'evidence.json').read_text())['audit']['sha256']
    require(len(inputs) == 7, 'Expected seven archived inputs')
    with TemporaryDirectory() as tmp, ZipFile(HERE / 'Continuation-Evidence.zip') as archive:
        work = Path(tmp)
        for name, expected in inputs.items():
            require(Path(name).name == name and name not in ('','..'), 'Unexpected input name')
            data = archive.read('reference/' + name)
            require(hashlib.sha256(data).hexdigest() == expected, f'Changed reference {name}')
            (work / name).write_bytes(data)
        for name in ('check.py', 'trajectories.csv', 'evidence.json', 'Continuation-Test.html'):
            dest = 'continuation_check.py' if name == 'check.py' else name
            require(archive.read(name) == (HERE / dest).read_bytes(), f'Archive differs for {name}')
        subprocess.run([sys.executable, '-I', str(HERE / 'continuation_check.py'), str(work)],
                       cwd=work, check=True, stdout=subprocess.DEVNULL)
        for name in ('trajectories.csv', 'evidence.json'):
            require((work / name).read_bytes() == (HERE / name).read_bytes(),
                    f'Exact replay mismatch for {name}. Compare Python and platform versions.')
    print('PASS: evidence digests, 7 reference files, ZIP contents and exact scalar replay.')
    if check_baseline:
        print('PASS: all',len(manifest['baseline_files']),'files match the archived baseline.')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--baseline', action='store_true')
    verify(parser.parse_args().baseline)
