// 3D 불 시뮬레이션 → 낱장 그림 (불길 한 덩어리). MAC 격자, MacCormack, 부력·팽창·소용돌이 살리기·식기
// gcc -O3 -march=native -ffast-math -fopenmp fire3d.c -o fire3d -lm
// ./fire3d out_prefix scale seed frames pre stepsPerFrame
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <omp.h>
static int NX, NY, NZ, SX, SY; // S = N+1
#define ID(x,y,z) ((x) + SX*((y) + SY*(z)))
static float *U,*V,*W,*U1,*V1,*W1,*T,*T1,*T2,*P,*D,*F,*FX,*FZ,*Cx,*Cy,*Cz,*Cm;
static size_t NN;
static float *al(void){ float *p = aligned_alloc(64, ((NN*4+63)/64)*64); memset(p,0,NN*4); return p; }
static inline float clampf(float a,float lo,float hi){ return a<lo?lo:a>hi?hi:a; }
static inline float tri(const float *A,float x,float y,float z,int mx,int my,int mz){
  x=clampf(x,0,mx-1.001f); y=clampf(y,0,my-1.001f); z=clampf(z,0,mz-1.001f);
  int i=(int)x,j=(int)y,k=(int)z; float a=x-i,b=y-j,c=z-k; const float *p=A+ID(i,j,k);
  float c00=p[0]+(p[1]-p[0])*a, c10=p[SX]+(p[SX+1]-p[SX])*a; const float *q=p+(size_t)SX*SY;
  float c01=q[0]+(q[1]-q[0])*a, c11=q[SX]+(q[SX+1]-q[SX])*a;
  float c0=c00+(c10-c00)*b, c1=c01+(c11-c01)*b; return c0+(c1-c0)*c; }
static inline void triMM(const float *A,float x,float y,float z,int mx,int my,int mz,float *lo,float *hi){
  x=clampf(x,0,mx-1.001f); y=clampf(y,0,my-1.001f); z=clampf(z,0,mz-1.001f);
  int i=(int)x,j=(int)y,k=(int)z; const float *p=A+ID(i,j,k),*q=p+(size_t)SX*SY; float v[8]={p[0],p[1],p[SX],p[SX+1],q[0],q[1],q[SX],q[SX+1]};
  float l=v[0],h=v[0]; for(int n=1;n<8;n++){ if(v[n]<l)l=v[n]; if(v[n]>h)h=v[n]; } *lo=l; *hi=h; }
// 속도 (칸 가운데 좌표 기준 x+0.5…)
static inline void vel(float x,float y,float z,float *a,float *b,float *c){ // 격자 좌표 (칸 모서리 0)
  *a=tri(U,x,y-0.5f,z-0.5f,NX+1,NY,NZ); *b=tri(V,x-0.5f,y,z-0.5f,NX,NY+1,NZ); *c=tri(W,x-0.5f,y-0.5f,z,NX,NY,NZ+1); }
static void advect(const float *A,float *O,float *tmp,float dt,float ox,float oy,float oz,int mx,int my,int mz){
  #pragma omp parallel for schedule(static)
  for(int k=0;k<mz;k++)for(int j=0;j<my;j++)for(int i=0;i<mx;i++){
    float x=i+ox,y=j+oy,z=k+oz,a,b,c; vel(x,y,z,&a,&b,&c); float a2,b2,c2; vel(x-0.5f*dt*a,y-0.5f*dt*b,z-0.5f*dt*c,&a2,&b2,&c2);
    tmp[ID(i,j,k)]=tri(A,x-dt*a2-ox,y-dt*b2-oy,z-dt*c2-oz,mx,my,mz); }
  #pragma omp parallel for schedule(static)
  for(int k=0;k<mz;k++)for(int j=0;j<my;j++)for(int i=0;i<mx;i++){
    float x=i+ox,y=j+oy,z=k+oz,a,b,c; vel(x,y,z,&a,&b,&c); float a2,b2,c2; vel(x-0.5f*dt*a,y-0.5f*dt*b,z-0.5f*dt*c,&a2,&b2,&c2);
    float back=tri(tmp,x+dt*a2-ox,y+dt*b2-oy,z+dt*c2-oz,mx,my,mz), lo,hi; triMM(A,x-dt*a2-ox,y-dt*b2-oy,z-dt*c2-oz,mx,my,mz,&lo,&hi);
    float v=tmp[ID(i,j,k)]+0.5f*(A[ID(i,j,k)]-back); O[ID(i,j,k)]=clampf(v,lo,hi); } }
static float h3(int x,int y,int z,int s){ unsigned n=(unsigned)(x*73856093)^(unsigned)(y*19349663)^(unsigned)(z*83492791)^(unsigned)(s*2654435761u); n^=n>>13; n*=1274126177u; n^=n>>16; return (n&0xffffff)/16777215.f; }
static float vn(float x,float y,float z,int s){ int i=floorf(x),j=floorf(y),k=floorf(z); float a=x-i,b=y-j,c=z-k; a=a*a*(3-2*a); b=b*b*(3-2*b); c=c*c*(3-2*c);
  #define L(p,q,t) ((p)+((q)-(p))*(t))
  return L(L(L(h3(i,j,k,s),h3(i+1,j,k,s),a),L(h3(i,j+1,k,s),h3(i+1,j+1,k,s),a),b),L(L(h3(i,j,k+1,s),h3(i+1,j,k+1,s),a),L(h3(i,j+1,k+1,s),h3(i+1,j+1,k+1,s),a),b),c); }
int main(int ac,char**av){
  const char *out=av[1]; float sc=atof(av[2]); int seed=atoi(av[3]), frames=atoi(av[4]), pre=atoi(av[5]), spf=atoi(av[6]);
  // 조절값
  float buoy=ac>7?atof(av[7]):9.0f, cool=ac>8?atof(av[8]):1.15f, conf=ac>9?atof(av[9]):1.5f, expan=ac>10?atof(av[10]):1.6f, rxk=ac>11?atof(av[11]):0.24f, flick=ac>12?atof(av[12]):1.0f;
  NX=(int)(96*sc); NY=(int)(160*sc); NZ=(int)(64*sc); SX=NX+1; SY=NY+1; NN=(size_t)SX*SY*(NZ+1);
  U=al();V=al();W=al();U1=al();V1=al();W1=al();T=al();T1=al();T2=al();P=al();D=al();F=al();FX=al();FZ=al();Cx=al();Cy=al();Cz=al();Cm=al();
  // 길이 단위: 카드 높이 = 1.0, 칸 = 1/NY
  float ek=getenv("EK")?atof(getenv("EK")):9.0f; float h=1.0f/NY, dt=1.0f/60.0f/2.0f*2.0f; float fps=getenv("FPS")?atof(getenv("FPS")):40.0f; dt=1.0f/(fps*spf); float idh=dt/h;
  double t0=omp_get_wtime(); float t=0; int total=(pre+frames)*spf;
  for(int st=0;st<total;st++){
    t+=dt;
    // 불씨 (바닥): 울퉁불퉁한 타원 자리에서 뜨거운 기체
    float src=0.055f; int ys=(int)(src*NY)+1;
    #pragma omp parallel for schedule(static)
    for(int k=0;k<NZ;k++)for(int j=0;j<ys;j++)for(int i=0;i<NX;i++){
      float x=(i+0.5f-NX*0.5f)*h, z=(k+0.5f-NZ*0.5f)*h, y=(j+0.5f)*h; float r=sqrtf((x/rxk)*(x/rxk)+(z/(rxk*0.62f))*(z/(rxk*0.62f)));
      float n=0.6f*vn(x*7.5f+3,z*7.5f,t*2.6f*flick,seed)+0.4f*vn(x*16,z*16+5,t*5.2f*flick,seed+7);
      float s=clampf((1.0f-r)*2.2f,0,1)*clampf((n-0.33f)*3.2f,0,1)*(1.0f-y/src); if(s>0){ float *q=&T[ID(i,j,k)]; float v=s*1.25f; if(v>*q)*q=v; } }
    // 힘: 부력 + 소용돌이 살리기
    #pragma omp parallel for schedule(static)
    for(int k=1;k<NZ-1;k++)for(int j=1;j<NY-1;j++)for(int i=1;i<NX-1;i++){
      float uy=(U[ID(i,j+1,k)]+U[ID(i+1,j+1,k)]-U[ID(i,j-1,k)]-U[ID(i+1,j-1,k)])*0.25f, uz=(U[ID(i,j,k+1)]+U[ID(i+1,j,k+1)]-U[ID(i,j,k-1)]-U[ID(i+1,j,k-1)])*0.25f;
      float vx=(V[ID(i+1,j,k)]+V[ID(i+1,j+1,k)]-V[ID(i-1,j,k)]-V[ID(i-1,j+1,k)])*0.25f, vz=(V[ID(i,j,k+1)]+V[ID(i,j+1,k+1)]-V[ID(i,j,k-1)]-V[ID(i,j+1,k-1)])*0.25f;
      float wx=(W[ID(i+1,j,k)]+W[ID(i+1,j,k+1)]-W[ID(i-1,j,k)]-W[ID(i-1,j,k+1)])*0.25f, wy=(W[ID(i,j+1,k)]+W[ID(i,j+1,k+1)]-W[ID(i,j-1,k)]-W[ID(i,j-1,k+1)])*0.25f;
      float a=wy-vz,b=uz-wx,c=vx-uy; int q=ID(i,j,k); Cx[q]=a;Cy[q]=b;Cz[q]=c;Cm[q]=sqrtf(a*a+b*b+c*c); }
    #pragma omp parallel for schedule(static)
    for(int k=2;k<NZ-2;k++)for(int j=1;j<NY-2;j++)for(int i=2;i<NX-2;i++){
      int q=ID(i,j,k); float gx=(Cm[q+1]-Cm[q-1])*0.5f, gy=(Cm[q+SX]-Cm[ID(i,j-1,k)])*0.5f, gz=(Cm[ID(i,j,k+1)]-Cm[ID(i,j,k-1)])*0.5f; float l=sqrtf(gx*gx+gy*gy+gz*gz)+1e-5f; gx/=l;gy/=l;gz/=l;
      float fx=gy*Cz[q]-gz*Cy[q], fy=gz*Cx[q]-gx*Cz[q], fz=gx*Cy[q]-gy*Cx[q]; float e=conf*dt*clampf(T[q]*3.0f,0.0f,1.0f);
      F[q]=fy*e; FX[q]=fx*e; FZ[q]=fz*e; }
    #pragma omp parallel for schedule(static)
    for(int k=2;k<NZ-2;k++)for(int j=1;j<NY-1;j++)for(int i=2;i<NX-2;i++){ int q=ID(i,j,k);
      U[q]+=0.5f*(FX[q]+FX[q-1]); W[q]+=0.5f*(FZ[q]+FZ[ID(i,j,k-1)]); V[q]+=0.5f*(F[q]+F[ID(i,j-1,k)])+dt*buoy*0.5f*(T[q]+T[ID(i,j-1,k)]); }
    // 압력: ∇·u = 팽창
    #pragma omp parallel for schedule(static)
    for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){ int q=ID(i,j,k); if(j==0) V[q]=0;
      float tt=T[q]; float dv=(U[q+1]-U[q]+V[q+SX]-(j?V[q]:0)+W[ID(i,j,k+1)]-W[q]); D[q]=dv-expan*h*tt*tt*(tt>0.25f?1.f:0.f); }
    float om=1.75f; int iters=st<8?90:34;
    for(int it=0;it<iters;it++)for(int c=0;c<2;c++){
      #pragma omp parallel for schedule(static)
      for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++){ int s0=(j+k+c)&1; for(int i=s0;i<NX;i+=2){ int q=ID(i,j,k);
        float s=0; int n=6; s+=i>0?P[q-1]:0; s+=i<NX-1?P[q+1]:0; s+=j<NY-1?P[q+SX]:0; if(j>0)s+=P[q-SX]; else n--; s+=k>0?P[q-(size_t)SX*SY]:0; s+=k<NZ-1?P[q+(size_t)SX*SY]:0;
        P[q]+=om*((s-D[q])/n-P[q]); } } }
    #pragma omp parallel for schedule(static)
    for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){ int q=ID(i,j,k); float p=P[q];
      U[q]-=p-(i>0?P[q-1]:0); W[q]-=p-(k>0?P[q-(size_t)SX*SY]:0); if(j>0)V[q]-=p-P[q-SX]; else V[q]=0;
      if(i==NX-1)U[q+1]-=0-p; if(k==NZ-1)W[ID(i,j,k+1)]-=0-p; if(j==NY-1)V[q+SX]-=0-p; }
    // 흐름
    advect(T,T1,T2,idh,0.5f,0.5f,0.5f,NX,NY,NZ);
    advect(U,U1,T2,idh,0,0.5f,0.5f,NX+1,NY,NZ); advect(V,V1,T2,idh,0.5f,0,0.5f,NX,NY+1,NZ); advect(W,W1,T2,idh,0.5f,0.5f,0,NX,NY,NZ+1);
    float *s; s=U;U=U1;U1=s; s=V;V=V1;V1=s; s=W;W=W1;W1=s; s=T;T=T1;T1=s;
    float dampv=expf(-dt*0.35f);
    #pragma omp parallel for schedule(static)
    for(size_t q=0;q<NN;q++){ float a=T[q]; a-=dt*cool*(0.55f+0.45f*a*a*a); T[q]=a>0?a:0; U[q]*=dampv; V[q]*=dampv; W[q]*=dampv; }
    if(getenv("DBG")&&st%20==0){float mt=0,mv=0,mu=0;for(size_t q=0;q<NN;q++){if(T[q]>mt)mt=T[q]; if(fabsf(V[q])>mv)mv=fabsf(V[q]); if(fabsf(U[q])>mu)mu=fabsf(U[q]);} fprintf(stderr,"%d T %.3f V %.3f U %.3f\n",st,mt,mv,mu);}
    if((st+1)%spf==0 && (st+1)/spf>pre){ int f=(st+1)/spf-pre-1; char nm[300]; sprintf(nm,"%s_%03d.pgm",out,f); FILE *fp=fopen(nm,"wb"); fprintf(fp,"P5\n%d %d\n65535\n",NX,NY);
      for(int j=NY-1;j>=0;j--)for(int i=0;i<NX;i++){ float e=0; for(int k=0;k<NZ;k++){ float v=T[ID(i,j,k)]; float g=clampf((v-0.06f)/0.55f,0,1); e+=g*g*(3-2*g)*h; }
        float o=1-expf(-e*ek); unsigned v=(unsigned)(clampf(o,0,1)*65535); fputc(v>>8,fp); fputc(v&255,fp); } fclose(fp); }
  }
  fprintf(stderr,"%.1fs %dx%dx%d steps %d\n",omp_get_wtime()-t0,NX,NY,NZ,total); return 0; }
