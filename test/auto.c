// Simulates the test that stops itself. gcc -O3 -march=native -ffast-math test/auto.c -o /tmp/auto -lm && /tmp/auto
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
static uint64_t s=88172645463325252ULL; static inline double U(){s^=s<<13;s^=s>>7;s^=s<<17;return (s>>11)*(1.0/9007199254740992.0);}
static double Z(){return sqrt(-2*log(1-U()))*cos(6.283185307179586*U());}
static const double B[10]={.1,-.1,.2,-.2,.35,-.35,.6,-.6,1,-1};
// returns workouts used when proven, 0 when not. dir gets the side.
static int run(int L,double gap,double sd,int maxp,double prog,double drift,int*dir){double W[10]={0};double mood=0;
 for(int k=1;k<=maxp;k++){ double m1,m2; mood=.6*mood+drift*Z(); m1=mood+prog*(2*k-2); mood=.6*mood+drift*Z(); m2=mood+prog*(2*k-1);
  for(int e=0;e<L;e++){int red2=U()<.5; double a=rint(24+m1+(red2?0:gap)+sd*Z()), b=rint(24+m2+(red2?gap:0)+sd*Z()); double d=red2?b-a:a-b; for(int i=0;i<10;i++) W[i]+=B[i]*d-log(cosh(B[i]*d));}
  double E=0; int bi=0; for(int i=0;i<10;i++){E+=exp(W[i])/10; if(W[i]>W[bi])bi=i;} if(k>=2&&E>=20){*dir=B[bi]>0;return 2*k;} } return 0;}
static int cmp(const void*a,const void*b){return *(int*)a-*(int*)b;}
int main(){int N=200000,dir;
 puts("FALSE ALARMS % (no difference)  L | plain | getting stronger 1 rep/workout + moods | big moods 4 reps");
 int Ls[]={1,3,6,9,12}; for(int i=0;i<5;i++){int L=Ls[i];double r[3];double pr[3]={0,1,1},dr[3]={0,1,4};for(int c=0;c<3;c++){int h=0;for(int j=0;j<N;j++)h+=run(L,0,1.7,8,pr[c],dr[c],&dir)>0;r[c]=100.0*h/N;}printf("%d | %.2f | %.2f | %.2f\n",L,r[0],r[1],r[2]);}
 N=20000; puts("POWER L gap | by4 by6 by8 by12 by16 | median | wrong side %");
 for(int L=1;L<=12;L++)for(int g=1;g<=3;g++){int c[17]={0},wr=0;int*v=malloc(N*4);for(int j=0;j<N;j++){int r=run(L,g,1.7,8,.3,1,&dir);v[j]=r?r:99;if(r){for(int q=r;q<=16;q++)c[q]++;wr+=!dir;}}qsort(v,N,4,cmp);printf("%d %d | %d %d %d %d %d | %d | %.2f\n",L,g,c[4]*100/N,c[6]*100/N,c[8]*100/N,c[12]*100/N,c[16]*100/N,v[N/2],100.0*wr/N);free(v);}
 puts("TIME (one unit = mean of 9 lifts), gap 0.5 1 2, day swing 1, cap 16 / 24"); for(int m=8;m<=12;m+=4)for(double g=.5;g<=2;g*=2){int h=0;for(int j=0;j<N;j++)h+=run(1,g*1,1.0,m,0,0,&dir)>0;printf("cap %d gap %.1f: %.0f%%\n",2*m,g,100.0*h/N);}
}
