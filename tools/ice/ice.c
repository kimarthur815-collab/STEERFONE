// 얼음 짜임 굽기 (썰매 필살기 '빙판' — js/ult/ice.js): gcc -O3 -march=native -ffast-math ice.c -lm -o ice && ./ice out.raw
//   한 칸 N×N(8m, 상하좌우로 이어짐)짜리 회색 그림 네 장을 2×2로 붙여 냄 (python3 bake.py가 assets/fx/ice.webp로)
//   0 금(호수 얼음처럼 길게 휘는 금 + 맞은 자리 별 모양 금) · 1 뿌연 얼음과 기포 · 2 성에가 자라는 차례(고사리 모양 — 어는 앞머리와 녹는 자리) · 3 성에 깃털
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#define N 1024
#define M (N-1)
static uint64_t S=88172645463325252ULL; static inline double U(){S^=S<<13;S^=S>>7;S^=S<<17;return (S>>11)*(1.0/9007199254740992.0);}
static double R(double a,double b){return a+(b-a)*U();} static double G(){return sqrt(-2*log(U()+1e-12))*cos(6.2831853*U());}
static float crack[N*N],milk[N*N],T[N*N],F[N*N],tmp[N*N];
#define AT(a,x,y) a[((y)&M)*N+((x)&M)]
static float grid[64][256*256];
static float vn(int k,int f,double x,double y){ // 이어지는 값 잡음 (f칸)
  double a=x/N*f,b=y/N*f;int i=floor(a),j=floor(b);double u=a-i,v=b-j;u=u*u*u*(u*(u*6-15)+10);v=v*v*v*(v*(v*6-15)+10);
#define g(p,q) grid[k][(((q)%f+f)%f)*f+(((p)%f+f)%f)]
  return (g(i,j)*(1-u)+g(i+1,j)*u)*(1-v)+(g(i,j+1)*(1-u)+g(i+1,j+1)*u)*v;
#undef g
}
static float fbm(int k,int f,int oct,double x,double y){float s=0,a=.5,w=0;for(int o=0;o<oct;o++){s+=a*vn(k+o,f<<o,x,y);w+=a;a*=.5;}return s/w;}
static void line(float*A,double x0,double y0,double x1,double y1,double w0,double w1,float v0,float v1,double soft){ // 굵기·세기가 변하는 선 (가장 센 값)
  double r=fmax(w0,w1)+soft+1,dx=x1-x0,dy=y1-y0,L2=dx*dx+dy*dy+1e-9;int ax=floor(fmin(x0,x1)-r),bx=ceil(fmax(x0,x1)+r),ay=floor(fmin(y0,y1)-r),by=ceil(fmax(y0,y1)+r);
  for(int y=ay;y<=by;y++)for(int x=ax;x<=bx;x++){double t=((x-x0)*dx+(y-y0)*dy)/L2;t=t<0?0:t>1?1:t;double d=hypot(x-x0-dx*t,y-y0-dy*t),w=w0+(w1-w0)*t;float v=v0+(v1-v0)*t,k=d<w?1:exp(-(d-w)*(d-w)/(soft*soft+1e-6)*2.5);float*p=&AT(A,x,y);if(v*k>*p)*p=v*k;}
}
static void runCrack(double x,double y,double a,double len,double w,float v,int dep){ // 휘며 달리는 금: 갈래는 예각으로
  double c=G()*.0009,st=6;float vv=v;for(double l=0;l<len;l+=st){double e=1-l/len;c+=(-c*.05+G()*.00042);a+=c*st+(U()<.06?G()*.2:0);double nx=x+cos(a)*st,ny=y+sin(a)*st;float nv=v*(.55+.45*vn(40,16,nx,ny)*1.6)*(e<.25?e*4:1);line(crack,x,y,nx,ny,w*.5*(.35+.65*e),w*.5*(.35+.65*e),vv,nv,.9);line(crack,x,y,nx,ny,0,0,vv*.22,nv*.22,w*3.4);vv=nv;x=nx;y=ny;
    if(dep<3&&U()<.022){double s=U()<.5?1:-1;runCrack(x,y,a+s*R(.3,.95),len*R(.18,.5)*(.4+.6*e),w*R(.45,.7),v*R(.6,.85),dep+1);}}
}
static void star(double x,double y,double r){int n=6+U()*5;double a0=U()*6.28;for(int i=0;i<n;i++){double a=a0+i*6.2832/n+G()*.16,l=r*R(.45,1.1),px=x,py=y;for(double q=0;q<l;q+=5){a+=G()*.09;double nx=px+cos(a)*5,ny=py+sin(a)*5,e=1-q/l;line(crack,px,py,nx,ny,.75*e+.25,.75*e+.2,.85*e+.1,.85*e,.8);px=nx;py=ny;}}
  for(int k=0;k<4;k++){double rr=r*R(.18,.62),a=U()*6.28,b=a+R(.5,1.7);for(double q=a;q<b;q+=.09)line(crack,x+cos(q)*rr,y+sin(q)*rr,x+cos(q+.09)*rr*(1+G()*.01),y+sin(q+.09)*rr,.3,.3,.4,.4,.8);}
  for(int yy=-r*.5;yy<r*.5;yy++)for(int xx=-r*.5;xx<r*.5;xx++){double d=hypot(xx,yy)/(r*.5);if(d<1){float*p=&AT(crack,(int)x+xx,(int)y+yy),v=.3*(1-d)*(1-d);if(v>*p)*p=v;}}}
// ---- 성에: 줄기 → 옆가지 → 잔가지. 자란 때 t를 가까운 데가 먼저 오게 적음
static void frost(double x0,double y0,double x1,double y1,float t0,float t1,double w,float v,double reach){
  double dx=x1-x0,dy=y1-y0,L2=dx*dx+dy*dy+1e-9;int ax=floor(fmin(x0,x1)-reach),bx=ceil(fmax(x0,x1)+reach),ay=floor(fmin(y0,y1)-reach),by=ceil(fmax(y0,y1)+reach);
  for(int y=ay;y<=by;y++)for(int x=ax;x<=bx;x++){double t=((x-x0)*dx+(y-y0)*dy)/L2;t=t<0?0:t>1?1:t;double d=hypot(x-x0-dx*t,y-y0-dy*t);if(d>reach)continue;float q=t0+(t1-t0)*t+d*2.4;float*p=&AT(T,x,y);if(q<*p)*p=q;float k=d<w?1:exp(-(d-w)*(d-w)*1.6);p=&AT(F,x,y);if(v*k>*p)*p=v*k;}
}
static void leaf(double x,double y,double a,double len,float t,int dep,double curl){ // dep 0 줄기 · 1 옆가지 · 2 잔가지
  double st=dep==0?4:dep==1?3:2.2,gap=dep==0?R(8,11):5.2,nxt=gap*R(.4,1);float sp=dep==0?1.0f:1.25f;int sd=1;
  for(double l=0;l<len;l+=st){double e=l/len;a+=curl*st+G()*(dep==0?.012:.025);double nx=x+cos(a)*st,ny=y+sin(a)*st;double w=(dep==0?1.15:dep==1?.62:.34)*(1-.75*e);frost(x,y,nx,ny,t,t+st*sp,w,(dep==0?1.f:dep==1?.82f:.6f)*(1-.35*e),dep==0?7:5);t+=st*sp;x=nx;y=ny;
    if(dep<2&&l>nxt){nxt+=gap*R(.75,1.25);double env=dep==0?pow(sin(3.14159*pow(e,.62)),.8)*len*.42+4:(1-e)*len*.34+2;for(int s=-1;s<=1;s+=2){if(U()<.1)continue;leaf(x,y,a+s*R(.78,1.05),env*R(.7,1.1),t,dep+1,-s*R(.004,.016)*(dep==0?1:.6));}}}
}
static int cmpf(const void*a,const void*b){float x=*(float*)a,y=*(float*)b;return x<y?-1:x>y;}
int main(int c,char**v){
  for(int k=0;k<64;k++)for(int i=0;i<256*256;i++)grid[k][i]=U();
  for(int i=0;i<13;i++)runCrack(U()*N,U()*N,U()*6.2832,R(700,1700),R(2.2,3.8),R(.8,1),0);
  for(int i=0;i<46;i++)runCrack(U()*N,U()*N,U()*6.2832,R(70,260),R(.9,1.5),R(.35,.65),2);
  for(int i=0;i<5;i++)star(U()*N,U()*N,R(46,104));
  // 뿌연 얼음 + 기포
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){double qx=x+90*(fbm(0,4,3,x,y)-.5),qy=y+90*(fbm(4,4,3,x,y)-.5);float a=fbm(8,3,5,qx,qy),b=fbm(14,8,5,qx,qy);float m=(a-.5)*2.3+.36+(b-.5)*1.1;milk[y*N+x]=m<0?0:m>1?1:m;}
  for(int q=0;q<34;q++){double cx=U()*N,cy=U()*N,sp=R(14,70);int n=8+U()*34;for(int i=0;i<n;i++){double x=cx+G()*sp,y=cy+G()*sp,r=R(1.2,3.2)+(U()<.16?R(2,7):0);float s=R(.35,.95);for(int yy=-r-2;yy<=r+2;yy++)for(int xx=-r-2;xx<=r+2;xx++){int X=(int)floor(x)+xx,Y=(int)floor(y)+yy;double d=hypot(X-x,Y-y);float k=exp(-(d-r)*(d-r)*1.1)*s+(d<r?.32*s:0);float*p=&AT(milk,X,Y);*p=*p+(1-*p)*k*.9;}}}
  // 성에
  for(int i=0;i<N*N;i++)T[i]=1e9;
  for(int i=0;i<30;i++){double x=U()*N,y=U()*N,a=U()*6.2832;float t=R(0,60);int n=2+U()*4;for(int k=0;k<n;k++)leaf(x,y,a+k*6.2832/n+G()*.25,R(120,310),t,0,G()*.0035);}
  for(int pass=0;pass<3;pass++){ // 빈 데는 가까운 가지에서 번져 나감
    const float a=3.1f,b=4.4f;for(int y=0;y<N;y++)for(int x=0;x<N;x++){float m=AT(T,x,y);m=fminf(m,AT(T,x-1,y)+a);m=fminf(m,AT(T,x,y-1)+a);m=fminf(m,AT(T,x-1,y-1)+b);m=fminf(m,AT(T,x+1,y-1)+b);AT(T,x,y)=m;}
    for(int y=N-1;y>=0;y--)for(int x=N-1;x>=0;x--){float m=AT(T,x,y);m=fminf(m,AT(T,x+1,y)+a);m=fminf(m,AT(T,x,y+1)+a);m=fminf(m,AT(T,x+1,y+1)+b);m=fminf(m,AT(T,x-1,y+1)+b);AT(T,x,y)=m;}}
  memcpy(tmp,T,sizeof T);qsort(tmp,N*N,4,cmpf);{static float lut[1025];for(int i=0;i<=1024;i++)lut[i]=tmp[(size_t)((double)i/1024*(N*N-1))];for(int i=0;i<N*N;i++){int lo=0,hi=1024;while(hi-lo>1){int m=(lo+hi)/2;if(lut[m]<=T[i])lo=m;else hi=m;}T[i]=(lo+(T[i]-lut[lo])/(lut[hi]-lut[lo]+1e-6))/1024;}}
  unsigned char*o=malloc(N*2*N*2);
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){float V[4]={AT(crack,x,y),milk[y*N+x],T[y*N+x],F[y*N+x]};for(int k=0;k<4;k++){float q=V[k]*255+.5f;q=q<0?0:q>255?255:q;o[((k/2)*N+y)*N*2+(k%2)*N+x]=(unsigned char)q;}}
  FILE*f=fopen(v[1],"wb");fwrite(o,1,N*2*N*2,f);fclose(f);return 0;
}
