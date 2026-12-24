// gcc -O3 -march=native -ffast-math test/verdicts.c -o /tmp/verdicts -lm && /tmp/verdicts
// Simulates the test that stops itself with three endings: one side wins, the same (surely under 2 reps apart), or not sure after 16 workouts.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
static uint64_t s=88172645463325252ULL; static inline double U(){s^=s<<13;s^=s>>7;s^=s<<17;return (s>>11)*(1.0/9007199254740992.0);}
static double Z(){return sqrt(-2*log(1-U()))*cos(6.283185307179586*U());}
static const double B[5]={.1,.2,.35,.6,1};
static double lc(double x){x=fabs(x);return x+log1p(exp(-2*x))-0.6931471805599453;}
typedef struct{double p[5],n[5];} W; static void add(W*w,double d){for(int i=0;i<5;i++){double x=B[i]*d,c=lc(x);w->p[i]+=x-c;w->n[i]+=-x-c;}}
static double up(W*w){double e=0;for(int i=0;i<5;i++)e+=exp(w->p[i])/5;return e;} static double dn(W*w){double e=0;for(int i=0;i<5;i++)e+=exp(w->n[i])/5;return e;} static double ev(W*w){return (up(w)+dn(w))/2;}
// 1 blue wins, 2 red wins, 3 the same, 0 not sure
static int run(int L,double gap,double sd,double prog,double drift,int*n){W a={0},hi={0},lo={0};double mood=0,sum=0;
 for(int k=1;k<=8;k++){mood=.6*mood+drift*Z();double m1=mood+prog*(2*k-2);mood=.6*mood+drift*Z();double m2=mood+prog*(2*k-1);
  for(int e=0;e<L;e++){int r=U()<.5;double x=rint(24+m1+(r?0:gap)+sd*Z()),y=rint(24+m2+(r?gap:0)+sd*Z()),d=r?y-x:x-y;sum+=d;add(&a,d);add(&hi,d-2);add(&lo,d+2);}
  if(k>=2){*n=2*k; if(ev(&hi)>=20&&ev(&lo)>=20&&fabs(sum/(k*L))<2)return 3; if(ev(&a)>=20){int red=up(&a)>dn(&a);if(red==(sum>0))return red?2:1;}}}
 *n=16;return 0;}
int main(){int N=60000;puts("lifts gap | blue red same unsure % | typical length when decided");double G[]={0,.5,1,1.5,2,2.5,3};int Ls[]={3,5,7,9,12};
 for(int i=0;i<5;i++)for(int g=0;g<7;g++){int c[4]={0},h[17]={0},n;for(int j=0;j<N;j++){int r=run(Ls[i],G[g],1.7,.5,1,&n);c[r]++;if(r)h[n]++;}int t=0,m=0,all=N-c[0];for(;m<17&&t<all/2.0;m++)t+=h[m];printf("%2d %.1f | %.1f %.1f %.1f %.1f | %d\n",Ls[i],G[g],100.0*c[1]/N,100.0*c[2]/N,100.0*c[3]/N,100.0*c[0]/N,all>N/20?m-1:0);}}
