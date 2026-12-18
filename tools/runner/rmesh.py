import struct,json,numpy as np
b=open('runner.glb','rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);o=20+n+8
T={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32};N={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def acc(i):
    a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];t=T[a['componentType']];k=N[a['type']];off=o+v.get('byteOffset',0)+a.get('byteOffset',0);st=v.get('byteStride',0) or k*np.dtype(t).itemsize
    raw=np.frombuffer(b,np.uint8,count=st*(a['count']-1)+k*np.dtype(t).itemsize,offset=off)
    idx=np.arange(a['count'])[:,None]*st+np.arange(k*np.dtype(t).itemsize)
    return raw[idx].copy().view(t).reshape(a['count'],k)
p=j['meshes'][0]['primitives'][0];A=p['attributes']
pos,nor,uv,jo,we=[acc(A[k]).astype(np.float64) for k in ['POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0']];jo=jo.astype(int);idx=acc(p['indices']).reshape(-1,3).astype(int)
if j['accessors'][A['WEIGHTS_0']]['componentType']!=5126: we=we/we.sum(1,keepdims=True)
sk=j['skins'][0];names=[j['nodes'][k].get('name') for k in sk['joints']]
ibm=acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1) # column-major -> M
