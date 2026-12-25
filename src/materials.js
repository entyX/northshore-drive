import * as THREE from 'three';
import { detailTexture } from './ground-detail.js';
import { foliageTexture } from './foliage.js';

// Uniforms shared by every world material, so one write restyles the city.
export const U = { uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uLook: { value: 0 }, uSky: { value: new THREE.Color('#9fc0d8') }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.4) }, uDetail: { value: 1 }, uGrain: { value: detailTexture() }, uLeaves: { value: foliageTexture() } };

const COMMON = /* glsl */`
uniform float uTime,uNight,uWet,uLook,uDetail; uniform vec3 uSky,uSun; varying vec3 vW;
float h21(vec2 p){p=mod(p,1021.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float band(float x,float c,float w){float a=fwidth(x)+1e-4;return smoothstep(w+a,w-a*.2,abs(x-c));}
vec3 look(vec3 c,vec3 clay,vec3 ink){return uLook<.5?c:uLook<1.5?mix(clay,c,.12):ink;}`;

function patch(m, key, { vHead = '', vBody = '', fHead = '', fColor = '', fEmit = '' }) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${vHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vBody}\nvec4 wp_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp_=instanceMatrix*wp_;\n#endif\nvW=(modelMatrix*wp_).xyz;`);
    if (key === 'leafy') s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}${fHead}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 emit_=vec3(0.);\n${fColor}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=emit_;\n${fEmit}`);
  };
  m.customProgramCacheKey = () => key; return m;
}

export function groundMaterial(map) {
  return patch(new THREE.MeshLambertMaterial({ map }), 'ground', { fHead: 'uniform sampler2D uGrain;', fColor: /* glsl */`
    vec3 g=diffuseColor.rgb; float dist=length(vW-cameraPosition);
    float water=smoothstep(.03,.09,g.b-g.r)*smoothstep(.0,.03,g.b-g.g); float grass=smoothstep(.01,.05,g.g-g.b)*(1.-water);
    g=mix(g,vec3(dot(g,vec3(.3,.6,.1)))*vec3(1.02,1.,.86),grass*.38); float n1=vn(vW.xz*.045), n2=vn(vW.xz*.6), n3=uDetail>.5?mix(.5,vn(vW.xz*5.),exp(-dist*.025)):.5, near=exp(-dist*.02);
    g*=mix(vec3(1.),vec3(.72+.5*n1,.8+.34*n1,.72+.4*n1),grass); float hi_=max(g.r,max(g.g,g.b)),sat_=(hi_-min(g.r,min(g.g,g.b)))/max(hi_,.01),lawn=grass*smoothstep(.24,.42,sat_),soil=smoothstep(.2,.4,sat_)*(1.-lawn);
    vec3 d1=texture2D(uGrain,vW.xz*.55).rgb-.5,d2=texture2D(uGrain,mat2(.8,.6,-.6,.8)*vW.xz*.21+.37).rgb-.5; float f1=uDetail*(1.-smoothstep(25.,90.,dist)),bl=d1.r*1.15+d2.r*.75;
    g*=1.+(n2-.5)*.22*grass+(n3-.5)*.12*near; g*=1.+f1*(1.-water)*(lawn*bl+soil*(d1.g*.8+d2.g*.7)+(1.-lawn)*(1.-soil)*(d1.b*.55+d2.b*.3)); g=mix(g,g*vec3(1.14,1.05,.72),f1*lawn*smoothstep(.05,.5,bl));
    vec3 V=normalize(cameraPosition-vW); float fr=pow(1.-clamp(V.y,0.,1.),4.);
    vec2 rp=vec2(vn(vW.xz*.35+uTime*.35)-.5,vn(vW.zx*.35-uTime*.3)-.5)*.16; vec3 N=normalize(vec3(rp.x,1.,rp.y)); float sp=pow(max(dot(reflect(-V,N),uSun),0.),160.);
    vec3 wc=mix(vec3(.012,.045,.05),uSky*.75,.12+.75*fr); g=mix(g,vec3(0.),water); emit_+=water*(wc*(1.-uNight*.4)+sp*(1.-uNight)*1.2);
    g*=1.-uWet*.3*(1.-water);
    vec2 q=abs(fract(vW.xz/40.-.5)-.5)*40.; float gl=band(min(q.x,q.y),0.,.06);
    float con=band(fract(vW.y/4.)*4.,2.,.05);
    diffuseColor.rgb=look(g,vec3(.62,.6,.56),vec3(.004,.02,.06)); if(uLook>1.5) emit_=vec3(.02,.12,.2)*(gl*.5+con*.9)*exp(-dist*.002)+water*vec3(0.,.05,.12); else if(uLook>.5) emit_*=.5;` });
}

// Lane markings are drawn from distances baked in each vertex, so they stay sharp at any range.
export const roadMaterial = () => patch(new THREE.MeshLambertMaterial({ color: '#ffffff' }), 'road', {
  vHead: 'attribute vec4 rd;attribute vec4 rm;varying vec4 vR;varying vec4 vM;', vBody: 'vR=rd;vM=rm;', fHead: 'varying vec4 vR;varying vec4 vM;',
  fColor: /* glsl */`
    float u=vR.x,v=vR.y,hw=vR.z,ty=floor(vR.w+.5),dist=length(vW-cameraPosition),near=exp(-dist*.03);
    float n=vn(vW.xz*.35),n2=uDetail>.5?mix(.5,vn(vW.xz*14.),exp(-dist*.05)):.5; vec3 c=vec3(.068,.07,.075)*(.86+.3*n)*(1.+(n2-.5)*.35*near); vec3 mk=vec3(0.); float ma=0.; vec3 white=vec3(.68),yel=vec3(.72,.42,.03);
    if(ty==1.||ty==2.){ float on=smoothstep(0.,.3,vM.x),sh=ty==2.?(hw>5.?1.6:.55):.55,lanes=max(1.,vM.y),w=(hw-sh)*2./lanes;
      ma=max(band(abs(u),hw-sh,.07),0.)*on; mk=white; if(ty==2.&&u>0.&&hw>4.){} if(ty==2.&&u<0.) mk=yel;
      float dash=smoothstep(.02,-.02,fract(v/12.)-.28),x=(u+hw-sh)/w,n=lanes;
      if(ty==1.){ float L=vM.z,R=vM.w,m=(L+R)*.5; bool rt=u>m; n=floor(lanes/16.+.01); if(rt) n=floor(lanes-n*16.+.5); w=max(.1,rt?hw-sh-R:L+hw-sh)/max(1.,n); x=(rt?u-R:L-u)/w;
        float y=R-L>.6?max(max(band(u,L,.06),band(u,R,.06)),max(band(u,L+.28,.05),band(u,R-.28,.05))*dash):band(abs(u-m),.14,.055); if(y*on>ma){ma=y*on;mk=yel;} }
      float k=floor(x+.5),dl=band(x*w,k*w,.06)*dash*on*(ty==1.?smoothstep(2.3,2.8,w):1.)*step(.5,k)*step(k,n-.5); if(dl>ma){ma=dl;mk=white;} /* measured outside any branch: line widths are undefined at a branch's edge */
      c*=1.-.12*smoothstep(.55,.2,abs(abs(fract(x)-.5)-.26)*w)*on;
    } else if(ty==3.){ c=vec3(.36,.35,.32)*(.9+.2*n); c*=1.-.25*band(fract(v/1.5)*1.5,.75,.012)*near; }
    else if(ty==4.){ float z=step(.5,fract((u*0.+v)/1.1)); c=mix(c,white,z*.92); }
    else if(ty==5.){ c=vec3(.2,.15,.09)*(.8+.4*n)*(1.+(n2-.5)*.6*near); }
    else if(ty==6.){ c=vec3(.095,.095,.098)*(.9+.2*n); ma=band(u,0.,.05)*step(fract(v/6.),.4); mk=yel; }
    else if(ty==7.){ c=vec3(.33,.32,.3)*(.6+.5*step(.3,fract(v/.38))); }
    else if(ty==8.){ c=vec3(.13,.12,.11)*(.8+.5*n2); c=mix(c,vec3(.07,.045,.03),step(fract(v/.6),.4)*step(abs(u),1.25)); c=mix(c,vec3(.4),band(abs(u),.72,.05)); }
    c=mix(c,mk,ma*(.82+.18*n2)); c*=1.-uWet*.42;
    float rl=ty<3.||ty==6.?1.:0.; diffuseColor.rgb=look(c,mix(vec3(.4),vec3(.8),ma),vec3(.01,.05,.12)); if(uLook>1.5) emit_=vec3(.05,.3,.42)*(band(abs(u),hw-.08,.06)*step(-5.,vM.x)*rl*.9+ma*.6); 
    if(uLook<.5&&uWet>.1){ vec3 V=normalize(cameraPosition-vW); float pud=smoothstep(.5,.75,vn(vW.xz*.22)); emit_+=uSky*uWet*(.03+.4*pow(1.-clamp(V.y,0.,1.),5.))*(.4+.6*pud); }` });

export const buildingMaterial = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.FrontSide }), 'building', {
  vHead: 'attribute vec4 bd;attribute vec2 be;varying vec4 vB;varying vec2 vE;', vBody: 'vB=bd;vE=be;', fHead: 'varying vec4 vB;varying vec2 vE;',
  fColor: /* glsl */`
    float s=floor(vB.w+.01),front=step(.25,fract(vB.w)),u=vB.x,v=vB.y,L=vB.z,H=vE.x,sd=vE.y,dist=length(vW-cameraPosition); vec3 base=diffuseColor.rgb,c=base; float win=0.,lit=0.,trim=0.;
    float fl=s==0.?2.8:s==2.?4.1:s==4.?3.6:s==8.?3.1:s==5.?H:s==3.?4.6:3.1, cw=s==0.?3.:s==1.?2.7:s==2.?2.4:s==4.?1.5:s==3.?3.4:s==5.?7.:s==7.?3.6:3.4;
    if(s<12.&&s!=9.){
      float nc=max(1.,floor(L/cw)),cx=u/L*nc,ci=floor(cx),fx=(fract(cx)-.5)*(L/nc),fi=floor(v/fl),fy=v-fi*fl; vec2 aa=vec2(fwidth(u),fwidth(v))+1e-3; float vis=1.-smoothstep(.25,1.1,max(aa.x,aa.y)); bool top=(fi+1.)*fl<=H+.7;
      vec2 hs=s==0.?vec2(.62,.6):s==1.?vec2(.8,.72):s==2.?vec2(.95,1.05):s==3.?vec2(1.45,1.25):s==4.?vec2(.68,1.1):s==7.?vec2(.45,1.6):s==11.?vec2(.6,.45):s==10.?vec2(1.55,1.4):vec2(0.); float cy=s==0.?1.55:s==2.?2.1:s==3.?1.65:s==4.?1.75:s==7.?2.7:s==11.?1.45:s==5.?0.:1.6; hs.x=min(hs.x,L/nc*.5-.18);
      if(s==3.&&fi>.5)hs.y=.7; if(L<1.6&&s!=4.)hs=vec2(0.); if(!top||(v<.05&&s!=2.&&s!=4.))hs=vec2(0.); if((s==0.||s==11.)&&front<.5&&h21(vec2(ci,floor(sd*91.+L)))<.22)hs=vec2(0.);
      vec2 d=abs(vec2(fx,fy-cy))-hs; if(hs.x>0.){ win=smoothstep(aa.x,-aa.x*.3,d.x)*smoothstep(aa.y,-aa.y*.3,d.y); trim=smoothstep(aa.x,-aa.x*.3,d.x-.11)*smoothstep(aa.y,-aa.y*.3,d.y-.11)-win; }
      if(s==0.||s==11.||s==6.) c*=1.-.13*smoothstep(.045,.0,abs(fract(v/.2)*.2-.02))*exp(-dist*.035);
      if(s==2.||(s==3.&&sd>.6)){ float r=floor(v/.09); float mort=max(step(fract(v/.09),.14),step(fract(u/.28+.5*mod(r,2.)),.05)); c*=1.+(vn(vec2(u*3.6,r))-.5)*.3; c=mix(c,vec3(.42,.38,.34),mort*.5*exp(-dist*.09)); if(fy<.35||v>H-.7) c=mix(c,vec3(.5,.48,.43),.75); }
      if(s==4.) c=mix(c,vec3(.5),step(fy,.3)*.3); if(s==5.){ c*=1.-.12*step(.5,fract(u*1.6))*exp(-dist*.02); float dk=step(abs(fx),1.7)*step(v,3.6)*step(.45,h21(vec2(ci,floor(sd*255.)))); c=mix(c,vec3(.32,.33,.34),dk); }
      if(s==8.){ float op=step(1.05,fy)*step(fy,2.75)*step(abs(fx),L/nc*.5-.25)*step(v,H-.6); c=mix(base,vec3(.035),op); emit_+=op*uNight*vec3(.5,.42,.28)*.25; }
      if(s==0.&&front>.5&&L>6.2){ float gx=u-.7; if(gx>0.&&gx<4.9&&v<2.9){ win=0.;trim=0.; } vec2 g=abs(vec2(gx-2.45,v-1.12))-vec2(2.4,1.12); float gd=smoothstep(aa.x,-aa.x,g.x)*smoothstep(aa.y,-aa.y,g.y); c=mix(c,vec3(.72)*(1.-.22*band(fract(v/.55)*.55,.02,.018)),gd);
        float dx=u-6.3; if(L>7.4&&abs(dx)<1.&&v<2.9){win=0.;trim=0.;} if(L>7.4){ vec2 q=abs(vec2(dx,v-1.05))-vec2(.48,1.05); c=mix(c,sd>.66?vec3(.25,.03,.02):sd>.33?vec3(.03,.08,.13):vec3(.16,.08,.04),smoothstep(aa.x,-aa.x,q.x)*smoothstep(aa.y,-aa.y,q.y)); } }
      if(s==3.&&front>.5&&v>3.1&&v<3.9) c=mix(c,sd>.6?vec3(.3,.04,.03):sd>.3?vec3(.03,.16,.12):vec3(.04,.08,.2),.85);
      win*=vis; trim*=vis; float avg=(1.-vis)*(hs.x*hs.y*4.)/(L/nc*fl)*.8; c=mix(c,s==2.?vec3(.36):vec3(.7),trim*.8);
      vec3 V=normalize(cameraPosition-vW),gl=mix(vec3(.025,.032,.038),uSky*.55,.18+.5*pow(1.-abs(dot(V,normalize(vec3(dFdx(vW.x),0.,dFdx(vW.z))+1e-4))),1.)*.5); lit=step(s==4.||s==2.?.45:s==3.?.25:.56,h21(floor(vec2(ci+sd*370.,fi*7.+sd*710.+L))));
      c=mix(c,gl,clamp(win+avg,0.,1.)); vec3 warm=mix(vec3(1.,.62,.28),vec3(.8,.9,1.),(s==4.||s==2.)?.6:h21(vec2(ci,floor(sd*99.)))*.25); emit_+=(win*lit+avg*.45)*uNight*warm*.95;
      c*=.72+.28*smoothstep(0.,2.2,v);
    } else if(s==20.){ float a=fwidth(vW.y)+.001; c*=.82+.36*vn(vW.xz*2.6); c*=1.-.2*smoothstep(.03,0.,abs(fract(vW.y/.14)*.14-.015))*smoothstep(.1,.02,a); c=mix(c,c*vec3(.75,1.05,.6),smoothstep(.55,.9,vn(vW.xz*.3+sd*9.))*.4); }
    else if(s==21.){ c*=.85+.25*vn(vW.xz*.5); }
    else if(s==30.){ // glass with a simple room behind it; L is the pane width, H the opening height
      vec3 n=normalize(cross(dFdx(vW),dFdy(vW))),V=normalize(cameraPosition-vW); if(dot(n,V)<0.) n=-n; vec3 t=vec3(-n.z,0.,n.x); float P=max(L,.2),k=floor(u/P),x=(fract(u/P)-.5)*P,room=floor(k*.5),r=h21(vec2(room+sd*413.,sd*97.)),r2=fract(r*17.3),r3=fract(r*43.7);
      vec2 aa=vec2(fwidth(u),fwidth(v))+1e-3; float fr=max(smoothstep(.04+aa.x,.04-aa.x*.3,P*.5-abs(x)),max(smoothstep(.05+aa.y,.05-aa.y*.3,min(v,H-v)),H>1.05&&H<2.&&sd>.4?band(v,H*.52,.022):0.));
      vec3 d=vec3(-dot(V,t),-V.y,max(dot(V,n),.05)); float hx=1.9,D=3.4+r2; vec3 o=vec3(x*.9+(r-.5)*1.2,v,0.); vec3 m=vec3(((d.x>0.?hx:-hx)-o.x)/(abs(d.x)<1e-3?(d.x<0.?-1e-3:1e-3):d.x),((d.y>0.?H+.4:-.85)-o.y)/(abs(d.y)<1e-3?(d.y<0.?-1e-3:1e-3):d.y),D/d.z); float q=min(m.x,min(m.y,m.z)); vec3 p=o+d*q;
      vec3 paint=mix(vec3(.62,.56,.45),vec3(.42,.48,.5),r2); vec3 rm=q==m.y?(d.y>0.?vec3(.75):mix(vec3(.24,.15,.08),vec3(.34,.32,.29),r3)):paint*(q==m.x?.8:1.); if(q==m.z){ vec2 a=abs(vec2(p.x-(r3-.5)*1.6,p.y-.9))-vec2(.45,.32); rm=mix(rm,mix(vec3(.12,.16,.2),vec3(.4,.22,.12),r2),step(max(a.x,a.y),0.)); } if(q!=m.y&&p.y<-.05&&p.z>1.) rm*=.55; rm*=exp(-p.z*.22);
      float cu=0.; if(r>.3) cu=step(P*.5-(.12+.24*r3)*P,abs(x))*step(1.,H); else if(r<.18) cu=step(H*(.25+.6*r2),v); vec3 cl=mix(vec3(.62,.6,.55),vec3(.5,.53,.55),r3)*(r<.18?.75+.25*step(.3,fract(v/.06)):.8+.2*sin(x*70.)); rm=mix(rm,cl,cu*.9);
      vec3 R=reflect(-V,n); float f=.1+.75*pow(1.-clamp(dot(n,V),0.,1.),3.); vec3 sky=R.y>0.?uSky*(.55+.5*vn(R.xz*3./(R.y+.35)+7.)):mix(vec3(.05,.065,.045),uSky*.4,exp(R.y*6.)); float on=step(.52,fract(r*91.7)); vec3 warm=mix(vec3(1.,.66,.34),vec3(.85,.93,1.),r3*.3);
      c=mix(mix(rm*.17,sky,f),base,fr); emit_+=(1.-fr)*(uNight*on*rm*warm*1.5+sky*f*.12*(1.-uNight)); win=1.-fr; trim=fr; }
    else if(s==32.){ if(front>.5){ vec2 q=abs(vec2(abs(u-L*.5)-L*.25,fract(v/1.02)*1.02-.5))-vec2(L*.17,.36); c*=1.-.3*smoothstep(.03,.0,abs(max(q.x,q.y))); if(v>1.45&&sd>.5) c=mix(c,vec3(.05,.07,.08),step(max(q.x,q.y),-.03)); } else { float pw=L>3.7?L/6.:L/4.; vec2 q=abs(vec2((fract(u/pw)-.5)*pw,(fract(v/(H/4.))-.5)*H/4.))-vec2(pw*.36,H*.085); c*=1.-.22*smoothstep(.03,.0,abs(max(q.x,q.y)))*exp(-dist*.02); c*=1.-.35*smoothstep(.02,.0,abs(fract(v/(H/4.)+.5)-.5)*H/4.); if(sd>.55&&v>H*.77) c=mix(c,vec3(.05,.06,.07),step(max(q.x,q.y),0.)); } }
    else if(s==33.){ c=mix(c,vec3(.9,.8,.6),.5); emit_+=uNight*vec3(1.6,1.05,.55); }
    else { float fade=exp(-dist*.03);
      if(s==24.) c*=1.-.3*smoothstep(.028,.0,fract(v/.17)*.17)*fade; else if(s==26.) c*=1.-.24*smoothstep(.03,.0,abs(fract(u/.42)-.5)*.42-.012)*fade;
      else if(s==25.){ fade*=1.-smoothstep(.018,.05,max(fwidth(v),fwidth(u)*.35)); float r=floor(v/.075); c*=1.+(vn(vec2(u*4.6+r*3.,r))-.5)*.45*fade; c=mix(c,vec3(.4,.37,.33),max(step(fract(v/.075),.15),step(fract(u/.22+.5*mod(r,2.)),.05))*.55*fade); }
      else if(s==27.){ float r=floor(v/.19),k=floor(u/.16+h21(vec2(r,3.))*4.); c*=.82+.36*h21(vec2(k,r)); c*=1.-.35*smoothstep(.03,.0,fract(v/.19)*.19)*fade; }
      else if(s==28.){ float r=floor(v/.17),k=floor(u/.34+h21(vec2(r,7.))*3.); vec2 q=vec2(fract(u/.34+h21(vec2(r,7.))*3.)*.34,fract(v/.17)*.17); c*=.65+.65*h21(vec2(k,r)); c=mix(c,vec3(.3,.29,.27),step(min(min(q.x,.34-q.x),min(q.y,.17-q.y)),.011)*fade); }
      else c*=.93+.13*vn(vW.xz*.7+vW.y);
      if(s!=31.){ c*=.93+.12*vn(vec2(u*.35+vW.x*.1,v*.5)); c*=.78+.22*smoothstep(-.1,1.1,v); c*=1.-.3*smoothstep(H-.75,H-.05,v)*step(v,H+.05); } }
    diffuseColor.rgb=look(c*(1.-uWet*.1),s>=20.&&s<22.?vec3(.8,.79,.76):mix(vec3(.88,.87,.84),vec3(.5),win*.5),vec3(.006,.03,.075)); if(uLook>1.5) emit_=vec3(.12,.5,.7)*(s<12.?max(trim+win*.12,max(band(v,H,.07),max(band(u,0.,.06),band(u,L,.06))))*.8:s==31.?.3:s==30.?trim*.6+.1:s>=22.?max(band(v,H,.07),max(band(u,0.,.06),band(u,L,.06)))*.8:.0)+vec3(.0,.012,.02); else if(uLook>.5) emit_*=.6;` });

// 'car' is for shapes from simpleCar only: its `paint` attribute keeps the car's colour off glass, lamps and tyres.
export const propMaterial = ({ key = '' } = {}) => patch(new THREE.MeshLambertMaterial({ vertexColors: true }), `prop${key}`, { fColor: 'vec3 c=diffuseColor.rgb; diffuseColor.rgb=look(c,mix(vec3(.75,.74,.71),c,.2),vec3(.02,.1,.17)); if(uLook>1.5) emit_=vec3(.01,.05,.08);', ...(key === 'car' && { vHead: 'attribute float paint;', vBody: '\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb=mix(color.rgb,vColor.rgb,paint);\n#endif\n' }) });
// Lamp arms differ in length: the instance's z scale moves the lamp head out without stretching the pole.
const ARM = (pole) => `#ifdef USE_INSTANCING\nfloat ak_=length(instanceMatrix[2].xyz);transformed.z=${pole ? 'position.z<.3?position.z/ak_:' : ''}(position.z-2.)/ak_+2.;\n#endif`;
export const lampMaterial = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'lamp', { vBody: ARM(true), fColor: 'vec3 c=diffuseColor.rgb; diffuseColor.rgb=look(c,vec3(.75,.74,.71),vec3(.02,.1,.17)); if(uLook>1.5) emit_=vec3(.01,.05,.08);' });
export const reachOut = (vertexShader) => vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${ARM(false)}`);
// Sign faces and street names pick their atlas cell from an instance attribute. Backs are bare aluminium; faces return headlight at night.
const CELL = 'attribute float cell;', cellBody = (cols, rows, flip) => `vMapUv=vec2((mod(cell,${cols}.)+uv.x)/${cols}.,${flip ? `1.-(floor(cell/${cols}.)+1.-uv.y)/${rows}.` : `(floor(cell/${cols}.)+1.-uv.y)/${rows}.`});`;
export const signMaterial = (map, cols, rows) => patch(new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.5 }), 'sign', { vHead: CELL, vBody: cellBody(cols, rows, true), fColor: 'vec3 c=gl_FrontFacing?diffuseColor.rgb:vec3(.34,.35,.35); diffuseColor.rgb=look(c,mix(vec3(.75),c,.45),c*.35)*(1.-.75*uNight); emit_=gl_FrontFacing?c*(uLook>1.5?.35:.09+uNight*.1):vec3(0.);' });
export const bladeMaterial = (map, cols, rows) => patch(new THREE.MeshLambertMaterial({ map }), 'blade', { vHead: CELL, vBody: cellBody(cols, rows, false), fColor: 'float mk_=smoothstep(.25,.75,diffuseColor.r); vec3 c=mix(vec3(.0,.105,.05),vec3(.82),mk_); diffuseColor.rgb=look(c,mix(vec3(.75),c,.4),c*.4)*(1.-.75*uNight); emit_=c*(uLook>1.5?.35:.09+uNight*.1);' });
/** Shop name boards: lit from inside after dark. */
export const shopMaterial = (map) => patch(new THREE.MeshLambertMaterial({ map }), 'shop', { fColor: 'vec3 c=diffuseColor.rgb; float l_=dot(c,vec3(.3,.6,.1)); diffuseColor.rgb=look(c,mix(vec3(.75),c,.45),vec3(.01,.05,.1)); emit_=uLook>1.5?vec3(.12,.5,.7)*l_*.75:c*uNight*(.25+1.1*l_);' });
// Picks the leaf picture for a card: fir branches are 100 and up, broad leaves 1 to 50, trunks 0. Thinner far away, where the picture blurs, so crowns do not go bald.
const LEAF = `uniform sampler2D uLeaves; varying vec3 vLeaf;
vec2 leaf_(float far){ bool fir=vLeaf.z>99.; vec2 q=vLeaf.xy; float flip=step(.5,fract(vLeaf.z*.5+.25)); if(!fir){ if(flip>.5)q=q.yx; if(fract(vLeaf.z*.25+.1)>.5)q.x=-q.x; q=q*.5+.5; } else { q.y=(flip>.5?-q.y:q.y)*.5+.5; }
q=clamp(q,.004,.996); vec4 t=texture2D(uLeaves,vec2(q.x*.5+(fir?0.:.5),q.y)); return vec2(t.r-mix(.5,.26,far),t.g); }`;
/** Shadows of nearby trees have gaps between the leaves too. */
export const leafShadow = () => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.uniforms.uLeaves = U.uLeaves; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 leaf;varying vec3 vLeaf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf=leaf;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${LEAF}`).replace('#include <map_fragment>', 'if(vLeaf.z>.5&&leaf_(.5).x<0.) discard;'); }; m.customProgramCacheKey = () => 'leafshadow'; return m; };
/** `leafy` cuts the cards of nearby crowns into leaves. */
export const treeMaterial = (leafy) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: leafy ? THREE.DoubleSide : THREE.FrontSide }), leafy ? 'leafy' : 'tree', {
  vBody: `${leafy ? 'vLeaf=leaf;' : ''}vTop=step(.02,color.g-color.r);\n#ifdef USE_INSTANCING\nfloat ph_=instanceMatrix[3].x*.3+instanceMatrix[3].z*.2;transformed.x+=sin(uTime*1.3+ph_)*.012*position.y*position.y;\n#endif`,
  vHead: `uniform float uTime;varying float vTop;${leafy ? 'attribute vec3 leaf;varying vec3 vLeaf;' : ''}`, fHead: `varying float vTop;${leafy ? LEAF : ''}`,
  fColor: `float sh_=1.; ${leafy ? `float dc_=length(vW-cameraPosition); if(vLeaf.z>.3&&dc_<(vLeaf.z<.5?14.:5.)) discard; if(vLeaf.z<.3) sh_=.55+.55*vn(vec2(vW.x+vW.z,vW.x-vW.z)*13.+vec2(0.,vW.y*.6))+.35*vn(vec2((vW.x+vW.z)*30.,vW.y*5.)); else if(vLeaf.z<.5) sh_=.5;
    if(vLeaf.z>.5){ vec2 l_=leaf_(smoothstep(25.,140.,dc_)); if(l_.x<0.) discard; sh_=.3+1.25*l_.y; }` : ''}
    vec3 c=diffuseColor.rgb*(.8+.4*vn(vW.xz*1.7+vW.y*2.1))*sh_; diffuseColor.rgb=look(c,vec3(.55,.6,.52),vec3(.0,.045,.05)); if(uLook>1.5) emit_=vec3(.0,.05,.045);` });

// ------------------------------------------------------------ sky
export const TIMES = {
  day: { label: 'Clear day', top: '#3f7fc4', hor: '#c3d9e6', sun: '#fff1d8', si: 3.0, hemi: ['#d3e3f2', '#8c8a78', 2.1], dir: [0.45, 0.78, 0.42], night: 0, wet: 0, cloud: 0.42, fog: 1, exp: 0.95 },
  golden: { label: 'Golden hour', top: '#4a6fa5', hor: '#f3b983', sun: '#ffb066', si: 3.2, hemi: ['#c3c8dc', '#8a7460', 1.75], dir: [-0.86, 0.24, -0.3], night: 0.35, wet: 0, cloud: 0.55, fog: 1, exp: 1 },
  rain: { label: 'Seattle drizzle', top: '#7d8a93', hor: '#b3bdc2', sun: '#dfe8ee', si: 0.75, hemi: ['#c9d4da', '#6a6f66', 1.95], dir: [0.3, 0.9, 0.2], night: 0.22, wet: 1, cloud: 1, fog: 0.5, exp: 0.95 },
  night: { label: 'Night', top: '#050a18', hor: '#1c2740', sun: '#9db4e0', si: 0.9, hemi: ['#5a70a6', '#2b2d38', 1.7], dir: [-0.4, 0.7, 0.5], night: 1, wet: 0, cloud: 0.35, fog: 0.8, exp: 1.3 },
};
export function makeSky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { ...U, top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, cloud: { value: 0.4 } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p;}',
    fragmentShader: `varying vec3 d;uniform vec3 top,hor,sunC,uSun;uniform float cloud,uTime,uNight,uLook;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+7.)*.15+n(p*9.+1.)*.08;}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(1.-exp(-y*3.4),.9));float s=max(dot(v,uSun),0.);c+=sunC*(pow(s,900.)*4.+pow(s,24.)*.22*(1.-uNight*.7));
      if(v.y>.01){vec2 p=v.xz/(v.y+.12)*1.1+uTime*.006;float k=smoothstep(1.-cloud*.72,1.35-cloud*.6,fb(p)+.28)*smoothstep(.01,.2,v.y);vec3 cc=mix(hor*1.08,mix(sunC,vec3(1.),.6)*mix(.95,.1,step(.9,uNight)),.55);c=mix(c,cc*(.8+.3*fb(p*2.+4.)),k*.85);if(uNight>.9)c+=step(.9975,h(floor(v.xz/(v.y+.3)*260.)))*(1.-k)*.7;}
      if(uLook>1.5)c=mix(vec3(.004,.02,.05),vec3(.01,.045,.1),pow(1.-y,6.));else if(uLook>.5)c=mix(vec3(.84,.83,.8),vec3(.7,.74,.78),y);
      gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); s.frustumCulled = false; s.renderOrder = -20; return s;
}
