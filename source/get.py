import json,sys,os,urllib.request as u,urllib.parse as q
from concurrent.futures import ThreadPoolExecutor as P
S='rb.json' # the library's file list, fetched once
TREE='https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1'
RB='https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'
def get(j):
    url,to,size=j
    if os.path.exists(to) and (not size or os.path.getsize(to)==size): return 0
    os.makedirs(os.path.dirname(to) or '.',exist_ok=True)
    for k in range(4):
        try:
            d=u.urlopen(u.Request(url,headers={'User-Agent':'asset-fetch'}),timeout=120).read()
            if size and len(d)!=size: raise IOError('size %d != %d'%(len(d),size))
            open(to,'wb').write(d); return len(d)
        except Exception as e: err=e
    print('FAILED',to,err); return 0
def run(jobs):
    with P(8) as p: n=sum(p.map(get,jobs))
    print(len(jobs),'files,',round(n/1e6,1),'MB new')
def tree():
    if not os.path.exists(S): open(S,'wb').write(u.urlopen(TREE).read())
    return [x for x in json.load(open(S))['tree'] if x['type']=='blob']
def api(p): return json.load(u.urlopen(u.Request('https://api.polyhaven.com/'+p,headers={'User-Agent':'asset-fetch'})))
