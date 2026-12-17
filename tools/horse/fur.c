#include <math.h>
#include <stdlib.h>
#include <string.h>
// 삼각형마다 텍셀에 흐름 방향(픽셀 단위 단위벡터) 채움. uv [0..S], flow 3D per vertex
void raster(int nt,const int*tri,const float*P,const float*UV,const float*F,const float*M,int S,float*dir,float*mask){
 for(int t=0;t<nt;t++){const int*q=tri+3*t;float x[3],y[3];for(int k=0;k<3;k++){x[k]=UV[2*q[k]];y[k]=UV[2*q[k]+1];}
  float du1=x[1]-x[0],dv1=y[1]-y[0],du2=x[2]-x[0],dv2=y[2]-y[0],det=du1*dv2-du2*dv1;if(fabsf(det)<1e-9)continue;
  float Pu[3],Pv[3];for(int c=0;c<3;c++){float e1=P[3*q[1]+c]-P[3*q[0]+c],e2=P[3*q[2]+c]-P[3*q[0]+c];Pu[c]=(e1*dv2-e2*dv1)/det;Pv[c]=(e2*du1-e1*du2)/det;}
  float a=0,b=0,d=0;for(int c=0;c<3;c++){a+=Pu[c]*Pu[c];b+=Pu[c]*Pv[c];d+=Pv[c]*Pv[c];}float D=a*d-b*b;if(D<=0)continue;
  int x0=floorf(fminf(x[0],fminf(x[1],x[2])))-2,x1=ceilf(fmaxf(x[0],fmaxf(x[1],x[2])))+2,y0=floorf(fminf(y[0],fminf(y[1],y[2])))-2,y1=ceilf(fmaxf(y[0],fmaxf(y[1],y[2])))+2;
  for(int j=y0<0?0:y0;j<=y1&&j<S;j++)for(int i=x0<0?0:x0;i<=x1&&i<S;i++){float px=i+.5f-x[0],py=j+.5f-y[0];float w1=(px*dv2-du2*py)/det,w2=(du1*py-px*dv1)/det,w0=1-w1-w2;
   float m=fminf(w0,fminf(w1,w2));int in=m>=0;if(m<-.6f)continue;int o=j*S+i;if(!in&&mask[o]>0)continue;
   /* 가장자리 2픽셀 번짐 */ if(!in){float e=0;float L1=hypotf(du1,dv1),L2=hypotf(du2,dv2),L3=hypotf(x[2]-x[1],y[2]-y[1]);float h=fabsf(det);e=fmaxf(-w0*h/L3,fmaxf(-w1*h/L2,-w2*h/L1));if(e>2.f)continue;}
   float f[3];for(int c=0;c<3;c++)f[c]=w0*F[3*q[0]+c]+w1*F[3*q[1]+c]+w2*F[3*q[2]+c];
   float fu=0,fv=0;for(int c=0;c<3;c++){fu+=f[c]*Pu[c];fv+=f[c]*Pv[c];}float A=(d*fu-b*fv)/D,B=(a*fv-b*fu)/D,l=hypotf(A,B);if(l<1e-12)continue;
   dir[2*o]=A/l;dir[2*o+1]=B/l;mask[o]=in?1+w0*M[q[0]]+w1*M[q[1]]+w2*M[q[2]]:1e-3f+0*m;if(!in)mask[o]=.5f;}
 }}
void lic(int S,const float*dir,const float*mask,const float*noise,const float*len,float*out){
 for(int j=0;j<S;j++)for(int i=0;i<S;i++){int o=j*S+i;if(mask[o]<=0){out[o]=0;continue;}float s=noise[o],n=1;int L=(int)len[o];
  for(int sg=-1;sg<=1;sg+=2){float x=i+.5f,y=j+.5f;float pdx=dir[2*o]*sg,pdy=dir[2*o+1]*sg;for(int k=1;k<=L;k++){x+=pdx;y+=pdy;int a=(int)x,b=(int)y;if(a<0||b<0||a>=S||b>=S)break;int q=b*S+a;if(mask[q]<=0)break;float w=1-(float)k/(L+1);s+=noise[q]*w;n+=w*w;float dx=dir[2*q]*sg,dy=dir[2*q+1]*sg;if(dx*pdx+dy*pdy<.3f)break;pdx=dx;pdy=dy;}}
  out[o]=s/sqrtf(n);}}
