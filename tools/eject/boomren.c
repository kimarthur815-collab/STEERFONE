// 폭발 부피(boom3d가 낸 .g16) → 낱장 그림. 성긴 격자의 덩어리에, 처음 자리 좌표를 따라 흐르는 잔 소용돌이를 얹어 불과 그을음이 잘게 엉키게 그림
// gcc -O3 -march=native -ffast-math -fopenmp ren.c -o ren -lm && ./ren 앞이름 낱장번호 가로 세로 → 앞이름_번호.f32 (위에서 비친 빛 · 앞에서 비친 빛 · 불빛 · 가림)
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <immintrin.h>
#include <omp.h>
static float env(const char*n,float d){ const char*s=getenv(n); return s?atof(s):d; }
static inline float clampf(float a,float lo,float hi){ return a<lo?lo:a>hi?hi:a; }
static inline float sm(float a,float b,float x){ float t=clampf((x-a)/(b-a),0,1); return t*t*(3-2*t); }
static int NX,NY,NZ; static float *G,*GB; // 칸마다 8개: S T LA 둘레찬정도 RX RY RZ 늘어난정도 · GB: QX QY QZ 늘어난정도
static inline __m256 tri8(const float*G,float x,float y,float z){ x=clampf(x-0.5f,0,NX-1.001f); y=clampf(y-0.5f,0,NY-1.001f); z=clampf(z-0.5f,0,NZ-1.001f); int i=x,j=y,k=z; __m256 a=_mm256_set1_ps(x-i),b=_mm256_set1_ps(y-j),c=_mm256_set1_ps(z-k); size_t sx=8,sy=(size_t)NX*8,sz=(size_t)NX*NY*8; const float*p=G+i*sx+j*sy+k*sz;
  #define LL(u,v,t) _mm256_fmadd_ps(_mm256_sub_ps(v,u),t,u)
  #define R4(q) LL(LL(_mm256_load_ps(q),_mm256_load_ps(q+sx),a),LL(_mm256_load_ps(q+sy),_mm256_load_ps(q+sy+sx),a),b)
  __m256 m=R4(p),n=R4(p+sz); return LL(m,n,c); }
#define M 64
static float *NO; // 되풀이되는 잔 소용돌이 [M³][4]: 벡터 셋 + 무늬 하나
static void blur(float*A,float*T,float s){ int r=(int)(s*3+1); float w[64]; float q=0; for(int i=-r;i<=r;i++){ w[i+r]=expf(-0.5f*i*i/(s*s)); q+=w[i+r]; } for(int i=0;i<=2*r;i++)w[i]/=q; int st[3]={1,M,M*M};
  for(int d=0;d<3;d++){ memcpy(T,A,sizeof(float)*M*M*M);
    #pragma omp parallel for
    for(int n=0;n<M*M*M;n++){ int c=(n/st[d])%M; float v=0; for(int i=-r;i<=r;i++) v+=w[i+r]*T[n+(((c+i+4*M)%M)-c)*st[d]]; A[n]=v; } } }
static void band(float*A,unsigned seed){ float*T=malloc(sizeof(float)*M*M*M),*B=malloc(sizeof(float)*M*M*M); unsigned long long s=seed*7919ull+17; for(int n=0;n<M*M*M;n++){ float v=0; for(int k=0;k<4;k++){ s^=s<<13; s^=s>>7; s^=s<<17; v+=(float)(s&0xffffff)/0xffffff-0.5f; } A[n]=v; } memcpy(B,A,sizeof(float)*M*M*M); blur(A,T,0.85f); blur(B,T,1.7f); double q=0; for(int n=0;n<M*M*M;n++){ A[n]-=B[n]; q+=A[n]*A[n]; } q=1/sqrt(q/(M*M*M)); for(int n=0;n<M*M*M;n++)A[n]*=q; free(T); free(B); }
static inline __m128 no4(float x,float y,float z){ x-=floorf(x/M)*M; y-=floorf(y/M)*M; z-=floorf(z/M)*M; int i=x,j=y,k=z; float a=x-i,b=y-j,c=z-k; i&=M-1; j&=M-1; k&=M-1; int i1=(i+1)&(M-1),j1=(j+1)&(M-1),k1=(k+1)&(M-1); __m128 A=_mm_set1_ps(a),B=_mm_set1_ps(b),C=_mm_set1_ps(c);
  #define NN(p,q,r) _mm_load_ps(NO+4*((p)+M*((q)+M*(size_t)(r))))
  #define L4(u,v,t) _mm_fmadd_ps(_mm_sub_ps(v,u),t,u)
  return L4(L4(L4(NN(i,j,k),NN(i1,j,k),A),L4(NN(i,j1,k),NN(i1,j1,k),A),B),L4(L4(NN(i,j,k1),NN(i1,j,k1),A),L4(NN(i,j1,k1),NN(i1,j1,k1),A),B),C); }
int main(int ac,char**av){
  char nm[300]; sprintf(nm,"%s_%03d.g16",av[1],atoi(av[2])); int W=atoi(av[3]),H=atoi(av[4]); FILE*fp=fopen(nm,"rb"); float hd[8]; if(!fp||fread(hd,4,8,fp)!=8) return 1; NX=hd[0]; NY=hd[1]; NZ=hd[2]; float h=hd[3],t=hd[4],rr=hd[5];
  float wA=hd[6]; size_t n=(size_t)NX*NY*NZ; float *Fd[9]; unsigned short*b=malloc(n*2+64); for(int f=0;f<9;f++){ Fd[f]=aligned_alloc(64,((n*4+127)/64)*64); if(fread(b,2,n,fp)!=n) return 2; for(size_t q=0;q<n;q+=8){ float v[8]; _mm256_storeu_ps(v,_mm256_cvtph_ps(_mm_loadu_si128((__m128i*)(b+q)))); for(int e=0;e<8&&q+e<n;e++) Fd[f][q+e]=v[e]; } } fclose(fp);
  G=aligned_alloc(64,((n*32+63)/64)*64); GB=aligned_alloc(64,((n*32+63)/64)*64); memset(GB,0,n*32);
  #define I3(i,j,k) ((i)+NX*((j)+NY*(size_t)(k)))
  float *oc=malloc(n*4),*o2=malloc(n*4); for(size_t q=0;q<n;q++) oc[q]=clampf(Fd[0][q]*1.6f,0,1); { int st[3]={1,NX,NX*NY},mx[3]={NX,NY,NZ}; float sg=env("OCC",2.6f)*(NX/102.f); int r=(int)(sg*2.5f+1); float w[64],qs=0; for(int i=-r;i<=r;i++){ w[i+r]=expf(-0.5f*i*i/(sg*sg)); qs+=w[i+r]; } for(int d=0;d<3;d++){ memcpy(o2,oc,n*4);
    #pragma omp parallel for
    for(size_t q=0;q<n;q++){ int c=(q/st[d])%mx[d]; float v=0; for(int i=-r;i<=r;i++){ int e=c+i; if(e<0) e=d==1?-1-e:0; if(e>=mx[d]) e=mx[d]-1; v+=w[i+r]*o2[q+(long)(e-c)*st[d]]; } oc[q]=v/qs; } } }
  #pragma omp parallel for
  for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){ size_t q=I3(i,j,k); float L[2]; for(int s=0;s<2;s++){ float **R=s?Fd+6:Fd+2; int a=i>0?i-1:i,b2=i<NX-1?i+1:i,c=j>0?j-1:j,d=j<NY-1?j+1:j,e=k>0?k-1:k,f=k<NZ-1?k+1:k; float m=0; for(int v=0;v<3;v++){ float x=(R[v][I3(b2,j,k)]-R[v][I3(a,j,k)])/((b2-a)*h),y=(R[v][I3(i,d,k)]-R[v][I3(i,c,k)])/((d-c)*h),z=(R[v][I3(i,j,f)]-R[v][I3(i,j,e)])/((f-e)*h); m+=x*x+y*y+z*z; } L[s]=-0.5f*log2f(m/3+1e-4f); if(L[s]>4)L[s]=4; if(L[s]<-4)L[s]=-4; }
    float *g=G+8*q,*u=GB+8*q; g[0]=Fd[0][q]; g[1]=Fd[1][q]; g[2]=Fd[5][q]; g[3]=oc[q]; g[4]=Fd[2][q]; g[5]=Fd[3][q]; g[6]=Fd[4][q]; g[7]=L[0]; u[0]=Fd[6][q]; u[1]=Fd[7][q]; u[2]=Fd[8][q]; u[3]=L[1]; }
  NO=aligned_alloc(64,sizeof(float)*4*M*M*M); { float*A[4]; for(int c=0;c<4;c++){ A[c]=malloc(sizeof(float)*M*M*M); band(A[c],c+1); }
    #define AT(c,i,j,k) A[c][((i)&(M-1))+M*(((j)&(M-1))+M*((k)&(M-1)))]
    double q=0; for(int k=0;k<M;k++)for(int j=0;j<M;j++)for(int i=0;i<M;i++){ float*o=NO+4*(i+M*(j+M*(size_t)k)); o[0]=(AT(2,i,j+1,k)-AT(2,i,j-1,k)-AT(1,i,j,k+1)+AT(1,i,j,k-1))*0.5f; o[1]=(AT(0,i,j,k+1)-AT(0,i,j,k-1)-AT(2,i+1,j,k)+AT(2,i-1,j,k))*0.5f; o[2]=(AT(1,i+1,j,k)-AT(1,i-1,j,k)-AT(0,i,j+1,k)+AT(0,i,j-1,k))*0.5f; o[3]=AT(3,i,j,k); q+=o[0]*o[0]+o[1]*o[1]+o[2]*o[2]; } q=1/sqrt(q/(3.0*M*M*M)); for(size_t k=0;k<(size_t)M*M*M;k++) for(int c=0;c<3;c++) NO[4*k+c]*=q; }
  float sg=env("SG",42),ke=env("KE",3.0f),amp=env("AMP",0.55f),s0=env("S0",0.10f),mot=env("MOT",0.55f),ero=env("ERO",0.35f),edge=env("EDGE",0.55f),shd=env("SHD",1.0f),pw=env("PW",4.0f),tj=env("TJ",1.0f);
  int nq=env("OCT",4); float nex=env("NEXP",0.35f); float gr=env("GROW",0.35f); amp*=gr+(1-gr)*sm(0.01f,0.16f,t); (void)rr; float occ0=env("OC0",0.42f),occ1=env("OC1",0.92f),tg=env("TG",1.0f)*(1+env("TG1",0.0f)*sm(0.3f,0.05f,t));
  // 줄마다 볼 깊이
  float *lo=malloc(sizeof(float)*NX*NY),*hi=malloc(sizeof(float)*NX*NY); for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){ int a=NZ,c=-1; for(int k=0;k<NZ;k++){ float*q=G+8*(i+NX*(j+NY*(size_t)k)); if(q[0]>0.015f||q[1]>0.06f){ if(k<a)a=k; c=k; } } lo[j*NX+i]=a; hi[j*NX+i]=c; }
  float *im=calloc((size_t)W*H*4,4); float lx=0.42f,ly=0.80f,lz=0.42f;
  #pragma omp parallel for schedule(dynamic,2)
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){
    float gx=(x+0.5f)/W*NX, gy=(H-1-y+0.5f)/H*NY; int ci=gx,cj=gy; float a=1e9,c=-1; int rd=4; for(int j=cj-rd;j<=cj+rd;j++)for(int i=ci-rd;i<=ci+rd;i++){ if(i<0||j<0||i>=NX||j>=NY)continue; if(lo[j*NX+i]<a)a=lo[j*NX+i]; if(hi[j*NX+i]>c)c=hi[j*NX+i]; } if(c<0)continue; a-=rd; c+=rd+1; if(a<0)a=0; if(c>NZ)c=NZ;
    float tr=1,la=0,lf=0,e=0,dz=0.5f; float jit=0.5f; for(float z=c-jit*dz;z>a;z-=dz){
      float A[8]; _mm256_storeu_ps(A,tri8(G,gx,gy,z)); if(A[0]<0.002f&&A[1]<0.03f){ z-=dz*0.6f; continue; } float Q[8]; _mm256_storeu_ps(Q,tri8(GB,gx,gy,z));
      float dx=0,dy=0,dw=0,mn=0,mw=0; for(int s=0;s<2;s++){ float ws=s?1-wA:wA; if(ws<0.01f)continue; ws=sqrtf(ws); const float*R=s?Q:A+4; float L2=R[3]; int m0=floorf(L2); for(int q=m0;q<m0+nq+1;q++){ float ex=L2-q, w=ex>0?1-ex:ex<-(nq-1)?1-(-(nq-1)-ex):1; if(w<=0)continue; float sz=s0*exp2f(ex), f=4.6f*exp2f(q)/s0; float N[4]; _mm_storeu_ps(N,no4(R[0]*f+q*17.3f+s*31+640,R[1]*f+q*5.1f+640,R[2]*f+q*9.7f+640)); float k=ws*w*sz*amp/h*0.42f; dx+=k*N[0]; dy+=k*N[1]; dw+=k*N[2]; float mk=ws*w*exp2f(ex*nex); mn+=mk*N[3]; mw+=mk*mk; } }
      mn/=sqrtf(mw+1e-6f); float px=gx+dx,py=gy+dy,pz=z+dw; if(py<0.3f)py=0.3f; float B[8]; _mm256_storeu_ps(B,tri8(G,px,py,pz)); float S=B[0]*(1+ero*mn)-ero*0.10f*(1-mn*0.6f); if(S<=0.002f) continue;
      float C[8]; _mm256_storeu_ps(C,tri8(G,px+lx*1.6f,py+ly*1.6f,pz+lz*1.6f)); float sh=clampf(0.5f+shd*2.4f*(B[0]-C[0])/(B[0]+C[0]+0.25f),0.12f,1.0f);
      _mm256_storeu_ps(C,tri8(G,px+0.45f,py+0.75f,pz+1.9f)); float sf=clampf(0.55f+shd*2.2f*(B[0]-C[0])/(B[0]+C[0]+0.25f),0.10f,1.0f)*(1-0.55f*sm(0.45f,1.0f,B[3]))*(1+0.35f*mn);
      float in=sm(occ0,occ1,B[3]+0.16f*mn), T=B[1]*tg*(1-edge+edge*in)*(1+mot*mn); float g=clampf((T-0.10f)/1.0f,0,1.9f), o=1-expf(-sg*S*dz*h);
      la+=tr*o*B[2]*sh; lf+=tr*o*sf; e+=tr*o*powf(g,pw)*ke; tr*=1-o; if(tr<0.004f)break; }
    float Al=1-tr,*p=im+4*((size_t)y*W+x); p[0]=Al>1e-3f?la/Al:0; p[1]=Al>1e-3f?lf/Al:0; p[2]=e; p[3]=Al; }
  sprintf(nm,"%s_%03d.f32",ac>5?av[5]:av[1],atoi(av[2])); fp=fopen(nm,"wb"); int wh[2]={W,H}; fwrite(wh,4,2,fp); fwrite(im,4,(size_t)W*H*4,fp); fclose(fp); (void)tj; return 0; }
