/**
 * The picture of Ask Duncit's orb: a glass sphere with folding silk layers and
 * light trails, drawn by one fragment shader. Its colours are uniforms (cA the
 * theme colour, cB the brand red, cC the info blue), so it follows the theme.
 */
export const ASK_ORB_SHADER = `precision highp float;
uniform vec2 res;uniform float tA,tB,tC,level,wob,core,flow,trail,ripple,zoom,glow;uniform vec3 cA,cB,cC;
vec3 lit(vec3 c,float w){return mix(c,vec3(1.),w);}
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
vec3 pal(float x){x=fract(x);vec3 a=cA*.8,b=lit(cA,.3),c=lit(cB,.25),d=lit(cC,.25);
 x*=4.;return x<1.?mix(a,b,x):x<2.?mix(b,c,x-1.):x<3.?mix(c,d,x-2.):mix(d,a,x-3.);}
vec4 veil(vec3 q,float k,float nz){
 float a=atan(q.z,q.x);
 float cut=q.y-.10-(.24+.10*flow)*sin(a*2.+tB*1.3+k*2.1)-.12*sin(a*3.-tB*1.9+k);
 float m=smoothstep(-.012,.012,-cut);
 float edge=exp(-abs(cut)*70.);
 float fr=pow(1.-abs(nz),1.7);
 vec3 col=pal(.21*k+.30*q.y+.20*sin(a+tB*.6)+.05*tB);
 float silk=.5+.5*sin((q.y*1.2+a*.16)*85.+tB*3.);
 col*=.42+.66*fr+.16*silk*(.3+flow)+.22*q.x;
 float al=m*(.40+.46*fr)+edge*.45*step(-.08,-cut);
 col+=edge*lit(cA,.7)*.65;
 return vec4(col,clamp(al,0.,.92));}
void main(){
 vec2 p=(gl_FragCoord.xy*2.-res)/res.y*zoom;
 float an=atan(p.y,p.x),d0=length(p);
 float R=.90+wob*(.030*sin(an*3.+tC*2.1)+.024*sin(an*5.-tC*3.)+.016*sin(an*8.+tC*4.))+level*.055;
 float d=d0/R;vec3 c=vec3(0.);float A=0.;
 if(d<1.){
  vec2 u=p/R;
  c=mix(cA*.22,cA*.42,d*d);A=.62;
  for(int i=0;i<4;i++){float k=float(i);float r=.96-.07*k;float dd=dot(u,u)/(r*r);if(dd>=1.)continue;
   float z=sqrt(1.-dd);mat3 M=ry(tA*(.7+.18*k)+k*1.7)*rx(.6+k*.9+tA*.31)*rz(k*1.3+tA*.22);
   vec4 b=veil(M*vec3(u/r,-z),k,z);c=mix(c,b.rgb*.70,b.a*.85);A=max(A,b.a);
   vec4 f=veil(M*vec3(u/r,z),k+.5,z);c=mix(c,f.rgb,f.a*.70);A=max(A,f.a);}
  for(int i=0;i<4;i++){float k=float(i);float r=.70+.07*k;float dd=dot(u,u)/(r*r);if(dd>=1.)continue;
   mat3 M=rx(1.1+k*1.2+tA*.5)*ry(k*.9-tA*.4);float z=sqrt(1.-dd);
   for(int s=0;s<2;s++){vec3 q=M*vec3(u/r,s==0?z:-z);
    float run=fract((atan(q.z,q.x)/6.2832)-tC*(.22+.05*k)+k*.27);
    float w=abs(q.y);float g=exp(-w*w*5200.*r)*pow(run,3.);
    c+=g*trail*mix(lit(cA,.7),lit(cB,.7),k/3.);}}
  float g=exp(-dot(u,u)*(34.-12.*core));c+=lit(cB,.84)*g*(.35+.55*core);
  c+=lit(cA,.2)*exp(-dot(u,u)*4.)*.20*core;
  float rim=pow(d,9.);c+=mix(lit(cC,.25),lit(cB,.4),.5+.5*sin(an+tA*.5))*rim*.75;A=max(A,rim*.95);
  float hl=exp(-pow(length((u-vec2(-.36,.60))*vec2(1.,1.9)),2.)*22.);c+=hl*.34;
  A=mix(A,1.,.35);float aa=smoothstep(1.,1.-3./(res.y*.33),d);c*=aa;A*=aa;}
 float o=max(d-1.,0.);
 if(d>=.985){float h=exp(-o*7.)*(.34+.34*core+.5*level);vec3 hc=mix(cA,lit(cB,.2),.5+.5*sin(an+tA*.5));
  float rp=0.;for(int i=0;i<3;i++){float f=fract(tC*.42+float(i)/3.);rp+=exp(-pow((o-f*.42)*46.,2.))*(1.-f)*(1.-f);}
  h+=rp*ripple*(.35+level);h*=smoothstep(1.38,1.12,d0)*glow;c+=hc*h*step(0.,d-.985);A=max(A,h);}
 gl_FragColor=vec4(min(c,vec3(1.)),clamp(A,0.,1.));}`;
