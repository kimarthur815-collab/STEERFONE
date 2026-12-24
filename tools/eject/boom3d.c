// 3D 폭발 시뮬레이션 → 낱장 그림 (불덩이가 터져 굴러 오르다 검은 연기로). MAC 격자, MacCormack, 연료가 타며 부풂 · 부력 · 소용돌이 살리기 · 식기
// gcc -O3 -march=native -ffast-math -fopenmp boom3d.c -o boom3d -lm
// ./boom3d 앞이름 크기 씨앗 낱장수  → 낱장마다 32비트 실수 네 장 (오른쪽 위 빛 · 왼쪽 위 빛 · 불빛 · 가림)
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <omp.h>
static int NX, NY, NZ, SX, SY;
#define ID(x,y,z) ((x) + (size_t)SX*((y) + (size_t)SY*(z)))
static float *U,*V,*W,*U1,*V1,*W1,*T,*T1,*S,*S1,*F,*F1,*T2,*P,*D,*Cx,*Cy,*Cz,*Cm,*LA,*LB,*RX,*RY,*RZ,*QX,*QY,*QZ;
static size_t NN;
static float *al(void){ float *p = aligned_alloc(64, ((NN*4+63)/64)*64); memset(p,0,NN*4); return p; }
static float env(const char*n,float d){ const char*s=getenv(n); return s?atof(s):d; }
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
static inline void vel(float x,float y,float z,float *a,float *b,float *c){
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
static void advect1(const float *A,float *O,float dt){
  #pragma omp parallel for schedule(static)
  for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){ float x=i+0.5f,y=j+0.5f,z=k+0.5f,a,b,c,a2,b2,c2; vel(x,y,z,&a,&b,&c); vel(x-0.5f*dt*a,y-0.5f*dt*b,z-0.5f*dt*c,&a2,&b2,&c2); O[ID(i,j,k)]=tri(A,x-dt*a2-0.5f,y-dt*b2-0.5f,z-dt*c2-0.5f,NX,NY,NZ); } }
#include <immintrin.h>
static void put16(FILE*fp,const float*A){ unsigned short *b=malloc((size_t)NX*8*2); for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++){ for(int i=0;i<NX;i+=8){ float v[8]={0}; for(int q=0;q<8&&i+q<NX;q++)v[q]=A[ID(i+q,j,k)]; _mm_storeu_si128((__m128i*)(b+i),_mm256_cvtps_ph(_mm256_loadu_ps(v),0)); } fwrite(b,2,NX,fp); } free(b); }
static float h3(int x,int y,int z,int s){ unsigned n=(unsigned)(x*73856093)^(unsigned)(y*19349663)^(unsigned)(z*83492791)^(unsigned)(s*2654435761u); n^=n>>13; n*=1274126177u; n^=n>>16; return (n&0xffffff)/16777215.f; }
#define L(p,q,t) ((p)+((q)-(p))*(t))
static float vn(float x,float y,float z,int s){ int i=floorf(x),j=floorf(y),k=floorf(z); float a=x-i,b=y-j,c=z-k; a=a*a*(3-2*a); b=b*b*(3-2*b); c=c*c*(3-2*c);
  return L(L(L(h3(i,j,k,s),h3(i+1,j,k,s),a),L(h3(i,j+1,k,s),h3(i+1,j+1,k,s),a),b),L(L(h3(i,j,k+1,s),h3(i+1,j,k+1,s),a),L(h3(i,j+1,k+1,s),h3(i+1,j+1,k+1,s),a),b),c); }
static float fbm(float x,float y,float z,int s){ return 0.5f*vn(x,y,z,s)+0.3f*vn(x*2.1f,y*2.1f,z*2.1f,s+11)+0.2f*vn(x*4.3f,y*4.3f,z*4.3f,s+23); }
static float rnd(int i,int s){ return h3(i*7+1,i*13+5,s,99); }
static void project(int iters,float h,const float *burn,float expan){
  #pragma omp parallel for schedule(static)
  for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){ size_t q=ID(i,j,k); if(j==0) V[q]=0;
    D[q]=U[q+1]-U[q]+V[q+SX]-(j?V[q]:0)+W[ID(i,j,k+1)]-W[q]-(burn?expan*h*burn[q]:0); }
  float om=1.8f;
  for(int it=0;it<iters;it++)for(int c=0;c<2;c++){
    #pragma omp parallel for schedule(static)
    for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++){ int s0=(j+k+c)&1; for(int i=s0;i<NX;i+=2){ size_t q=ID(i,j,k);
      float s=0; int n=6; s+=i>0?P[q-1]:0; s+=i<NX-1?P[q+1]:0; s+=j<NY-1?P[q+SX]:0; if(j>0)s+=P[q-SX]; else n--; s+=k>0?P[q-(size_t)SX*SY]:0; s+=k<NZ-1?P[q+(size_t)SX*SY]:0;
      P[q]+=om*((s-D[q])/n-P[q]); } } }
  #pragma omp parallel for schedule(static)
  for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){ size_t q=ID(i,j,k); float p=P[q];
    U[q]-=p-(i>0?P[q-1]:0); W[q]-=p-(k>0?P[q-(size_t)SX*SY]:0); if(j>0)V[q]-=p-P[q-SX]; else V[q]=0; }
  for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++){ U[ID(NX,j,k)]+=P[ID(NX-1,j,k)]; } for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){ W[ID(i,j,NZ)]+=P[ID(i,j,NZ-1)]; } for(int k=0;k<NZ;k++)for(int i=0;i<NX;i++){ V[ID(i,NY,k)]+=P[ID(i,NY-1,k)]; } }
// 위에서 비스듬히 들어오는 빛이 연기를 지나 남는 양 (줄마다 위에서 아래로)
static void light(float *Lm,float dx,float dz,float sg,float h){
  for(int j=NY-1;j>=0;j--){
    #pragma omp parallel for schedule(static)
    for(int k=0;k<NZ;k++)for(int i=0;i<NX;i++){ float v=1; if(j<NY-1){ float x=clampf(i+dx,0,NX-1.001f),z=clampf(k+dz,0,NZ-1.001f); int a=(int)x,c=(int)z; float u=x-a,w=z-c; const float*p=Lm+ID(a,j+1,c),*q=p+(size_t)SX*SY; v=(p[0]*(1-u)+p[1]*u)*(1-w)+(q[0]*(1-u)+q[1]*u)*w; }
      Lm[ID(i,j,k)]=v*expf(-sg*S[ID(i,j,k)]*h*sqrtf(1+dx*dx+dz*dz)); } } }
int main(int ac,char**av){
  const char *out=av[1]; float sc=atof(av[2]); int seed=atoi(av[3]), frames=atoi(av[4]);
  float buoy=env("BUOY",3.4f), heavy=env("HEAVY",0.25f), conf=env("CONF",1.1f), expan=env("EXPAN",22.f), rate=env("RATE",9.f), heat=env("HEAT",2.6f), soot=env("SOOT",1.5f), cool=env("COOL",1.0f), kick=env("KICK",1.9f), TOT=env("TOT",2.3f), gam=env("GAM",1.7f), R0=env("R0",0.11f), damp=env("DAMP",0.9f), turb=env("TURB",1.0f), sgv=env("SG",30.f), sgl=env("SGL",13.f), ke=env("KE",9.f);
  NX=(int)(env("BW",168)*sc); NY=(int)(env("BH",136)*sc); NZ=(int)(env("BD",136)*sc); SX=NX+1; SY=NY+1; NN=(size_t)SX*SY*(NZ+1);
  U=al();V=al();W=al();U1=al();V1=al();W1=al();T=al();T1=al();S=al();S1=al();F=al();F1=al();T2=al();P=al();D=al();Cx=al();Cy=al();Cz=al();Cm=al();LA=al();LB=al();RX=al();RY=al();RZ=al();QX=al();QY=al();QZ=al(); float *B=al();
  float h=1.0f/(100*sc); // 길이 단위: 1 = 100칸(크기 1) → 가로 1.68, 세로 1.36
  double t0=omp_get_wtime();
  int nb=22; float bx[64],by[64],bz[64],br[64]; for(int b=0;b<nb;b++){ float a=6.2832f*rnd(b,seed), r=R0*sqrtf(rnd(b,seed+1))*(b?1.15f:0), e=rnd(b,seed+2); bx[b]=r*cosf(a); bz[b]=r*sinf(a); by[b]=0.035f+R0*0.95f*e*(1-0.5f*r/R0); br[b]=R0*(0.34f+0.4f*rnd(b,seed+3)); }
  #pragma omp parallel for schedule(static)
  for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){ float x=(i+0.5f-NX*0.5f)*h,y=(j+0.5f)*h,z=(k+0.5f-NZ*0.5f)*h, d=9; for(int b=0;b<nb;b++){ float q=sqrtf((x-bx[b])*(x-bx[b])+(y-by[b])*(y-by[b])+(z-bz[b])*(z-bz[b]))-br[b]; if(q<d)d=q; }
    float n=fbm(x*26,y*26,z*26,seed+40)-0.5f, f=clampf(0.5f-(d+n*0.05f)/(2.2f*h),0,1); size_t q=ID(i,j,k); F[q]=f*clampf((fbm(x*17,y*17,z*17,seed+50)-0.24f)*env("FC",2.6f),0.08f,1.9f); T[q]=f*1.1f; }
  #define REST(A,B,C) for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){ size_t q=ID(i,j,k); A[q]=(i+0.5f-NX*0.5f)*h; B[q]=(j+0.5f)*h; C[q]=(k+0.5f-NZ*0.5f)*h; }
  REST(RX,RY,RZ) REST(QX,QY,QZ) float ta0=0,ta1=0.030f,tb0=0,tb1=0.016f; // 두 벌을 번갈아 새로 잡음 (오래 끌려가 실처럼 늘어나지 않게): 다시 잡는 때가 갈수록 벌어짐
  // 처음 튕김: 바깥으로 (덩어리마다 세기가 다름)
  for(int c=0;c<3;c++){ float *A=c==0?U:c==1?V:W;
    #pragma omp parallel for schedule(static)
    for(int k=0;k<NZ+(c==2);k++)for(int j=0;j<NY+(c==1);j++)for(int i=0;i<NX+(c==0);i++){ float x=(i+(c==0?0:0.5f)-NX*0.5f)*h,y=(j+(c==1?0:0.5f))*h,z=(k+(c==2?0:0.5f)-NZ*0.5f)*h,r=sqrtf(x*x+y*y+z*z)+1e-4f; float g=expf(-powf(r/(R0*1.7f),3)); float dx=x/r,dy=(y+0.02f)/r,dz=z/r; float n=0.35f+1.5f*powf(vn(dx*3.1f+9,dy*3.1f,dz*3.1f,seed+60),1.5f); float dir=c==0?dx:c==1?dy*1.12f:dz;
      A[ID(i,j,k)]=kick*g*n*dir+turb*0.55f*g*(fbm(x*17+c*31,y*17,z*17,seed+70+c)-0.5f)*2; } }
  project(160,h,NULL,0);
  float t=0; int fi=0; long st=0;
  while(fi<frames){
    float tf=TOT*powf((fi+0.6f)/(frames-0.4f),gam);
    float vm=0; 
    #pragma omp parallel for reduction(max:vm) schedule(static)
    for(size_t q=0;q<NN;q++){ float a=fabsf(U[q])+0; if(a>vm)vm=a; a=fabsf(V[q]); if(a>vm)vm=a; a=fabsf(W[q]); if(a>vm)vm=a; }
    float dt=clampf(2.6f*h/(vm+1e-3f),1/900.f,1/90.f); int hit=0; if(t+dt>=tf){ dt=tf-t; hit=1; } if(dt<1e-5f)dt=1e-5f; t+=dt; float idh=dt/h; st++;
    // 타기: 연료 → 열 + 부풂 + 그을음
    #pragma omp parallel for schedule(static)
    for(size_t q=0;q<NN;q++){ float b=0; if(F[q]>1e-4f&&T[q]>0.18f){ b=F[q]*(1-expf(-rate*dt*(0.5f+0.5f*T[q]))); F[q]-=b; T[q]+=heat*b; S[q]+=soot*b; } B[q]=b/dt; }
    // 소용돌이 살리기 + 부력
    #pragma omp parallel for schedule(static)
    for(int k=1;k<NZ-1;k++)for(int j=1;j<NY-1;j++)for(int i=1;i<NX-1;i++){
      float uy=(U[ID(i,j+1,k)]+U[ID(i+1,j+1,k)]-U[ID(i,j-1,k)]-U[ID(i+1,j-1,k)])*0.25f, uz=(U[ID(i,j,k+1)]+U[ID(i+1,j,k+1)]-U[ID(i,j,k-1)]-U[ID(i+1,j,k-1)])*0.25f;
      float vx=(V[ID(i+1,j,k)]+V[ID(i+1,j+1,k)]-V[ID(i-1,j,k)]-V[ID(i-1,j+1,k)])*0.25f, vz=(V[ID(i,j,k+1)]+V[ID(i,j+1,k+1)]-V[ID(i,j,k-1)]-V[ID(i,j+1,k-1)])*0.25f;
      float wx=(W[ID(i+1,j,k)]+W[ID(i+1,j,k+1)]-W[ID(i-1,j,k)]-W[ID(i-1,j,k+1)])*0.25f, wy=(W[ID(i,j+1,k)]+W[ID(i,j+1,k+1)]-W[ID(i,j-1,k)]-W[ID(i,j-1,k+1)])*0.25f;
      float a=wy-vz,b=uz-wx,c=vx-uy; size_t q=ID(i,j,k); Cx[q]=a;Cy[q]=b;Cz[q]=c;Cm[q]=sqrtf(a*a+b*b+c*c); }
    #pragma omp parallel for schedule(static)
    for(int k=2;k<NZ-2;k++)for(int j=1;j<NY-2;j++)for(int i=2;i<NX-2;i++){
      size_t q=ID(i,j,k); float m=T[q]+S[q]; if(m<0.01f){ U1[q]=V1[q]=W1[q]=0; continue; } float gx=(Cm[q+1]-Cm[q-1])*0.5f, gy=(Cm[q+SX]-Cm[q-SX])*0.5f, gz=(Cm[ID(i,j,k+1)]-Cm[ID(i,j,k-1)])*0.5f; float l=sqrtf(gx*gx+gy*gy+gz*gz)+1e-5f; gx/=l;gy/=l;gz/=l;
      float e=conf*dt*clampf(m*2.5f,0,1)/(1); U1[q]=(gy*Cz[q]-gz*Cy[q])*e; V1[q]=(gz*Cx[q]-gx*Cz[q])*e+dt*(buoy*T[q]-heavy*S[q]); W1[q]=(gx*Cy[q]-gy*Cx[q])*e; }
    #pragma omp parallel for schedule(static)
    for(int k=3;k<NZ-3;k++)for(int j=2;j<NY-3;j++)for(int i=3;i<NX-3;i++){ size_t q=ID(i,j,k); U[q]+=0.5f*(U1[q]+U1[q-1]); V[q]+=0.5f*(V1[q]+V1[q-SX]); W[q]+=0.5f*(W1[q]+W1[q-(size_t)SX*SY]); }
    project(st<6?120:36,h,B,expan*0.01f*100*0.045f);
    advect(T,T1,T2,idh,0.5f,0.5f,0.5f,NX,NY,NZ); advect(S,S1,T2,idh,0.5f,0.5f,0.5f,NX,NY,NZ); if(t<0.6f){ advect(F,F1,T2,idh,0.5f,0.5f,0.5f,NX,NY,NZ); float*s=F;F=F1;F1=s; }
    { float *R[6]={RX,RY,RZ,QX,QY,QZ}; for(int c=0;c<6;c++){ advect1(R[c],T2,idh); memcpy(R[c],T2,NN*4); } if(t>=ta1){ REST(RX,RY,RZ) ta0=t; ta1=t+0.028f+0.62f*t; } if(t>=tb1){ REST(QX,QY,QZ) tb0=t; tb1=(t<0.02f?0.045f:t+0.028f+0.62f*t); } }
    advect(U,U1,T2,idh,0,0.5f,0.5f,NX+1,NY,NZ); advect(V,V1,T2,idh,0.5f,0,0.5f,NX,NY+1,NZ); advect(W,W1,T2,idh,0.5f,0.5f,0,NX,NY,NZ+1);
    float *s; s=U;U=U1;U1=s; s=V;V=V1;V1=s; s=W;W=W1;W1=s; s=T;T=T1;T1=s; s=S;S=S1;S1=s;
    float dv=expf(-dt*damp), ds=expf(-dt*env("THIN",0.55f)*clampf((t-0.5f)*1.6f,0,1));
    #pragma omp parallel for schedule(static)
    for(size_t q=0;q<NN;q++){ float a=T[q]; a-=dt*cool*(0.75f*a+0.42f*a*a*a); T[q]=a>0?a:0; S[q]*=ds; U[q]*=dv; V[q]*=dv; W[q]*=dv; }
    if(!hit) continue;
    // 그리기
    light(LA,0.75f,0.45f,sgl,h); light(LB,-0.75f,0.45f,sgl,h);
    char nm[300]; sprintf(nm,"%s_%03d.g16",out,fi); FILE *fp=fopen(nm,"wb"); float rr=0,rw=0; for(size_t q=0;q<NN;q++) if(S[q]>0.05f){ int i=q%SX,j=(q/SX)%SY,k=q/((size_t)SX*SY); float x=(i-NX*0.5f)*h,y=j*h,z=(k-NZ*0.5f)*h; rr+=S[q]*(x*x+y*y+z*z); rw+=S[q]; }
    float wa=1-fabsf(2*(t-ta0)/(ta1-ta0)-1), wb=1-fabsf(2*(t-tb0)/(tb1-tb0)-1); float hd[8]={NX,NY,NZ,h,t,sqrtf(rr/(rw+1e-6f)),wa/(wa+wb+1e-4f),t-ta0}; fwrite(hd,4,8,fp); put16(fp,S); put16(fp,T); put16(fp,RX); put16(fp,RY); put16(fp,RZ); put16(fp,LA); put16(fp,QX); put16(fp,QY); put16(fp,QZ); fclose(fp);
    if(fi%6==0) fprintf(stderr,"%d t %.3f vm %.2f steps %ld %.0fs\n",fi,t,vm,st,omp_get_wtime()-t0); fi++;
  }
  fprintf(stderr,"%.0fs %dx%dx%d steps %ld\n",omp_get_wtime()-t0,NX,NY,NZ,st); return 0; }
