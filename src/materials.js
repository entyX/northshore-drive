import * as THREE from 'three';
import { detailTexture } from './ground-detail.js';
import { foliageTexture, twigBytes } from './foliage.js';

// Uniforms shared by every world material, so one write restyles the city.
export const U = { uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uLook: { value: 0 }, uSky: { value: new THREE.Color('#9fc0d8') }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.4) }, uDetail: { value: 1 }, uSnow: { value: 0 }, uShop: { value: new THREE.Vector4(0, 0, 0, 9) }, uFlood: { value: 0 }, uGrain: { value: detailTexture() }, uLeaves: { value: foliageTexture() }, uTwigs: { value: foliageTexture(twigBytes()) } };

const COMMON = /* glsl */`
uniform float uTime,uNight,uWet,uLook,uDetail,uSnow,uFlood; uniform vec3 uSky,uSun; varying vec3 vW;
/* The light towers of the stadium after dark, as extra light on what stands inside it. */
float flood(){ return uLook>1.5?0.:uFlood*smoothstep(92.,60.,distance(vW.xz,vec2(-1476.5,-318.3))); }
float h21(vec2 p){p=mod(p,1021.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float band(float x,float c,float w){float a=fwidth(x)+1e-4;return smoothstep(w+a,w-a*.2,abs(x-c));}
const vec3 SNOW=vec3(.77,.8,.85);
/* How much snow lies here: uSnow is 0 without winter, 1 for the usual light cover, more after heavy snowfall. */
float lying(float up,float hold){ if(uSnow<.01||uLook>1.5) return 0.; float n=vn(vW.xz*.55)*.55+vn(vW.xz*2.7)*.3+vn(vW.xz*9.)*.15; return smoothstep(hold,hold+.32,up)*clamp(smoothstep(.62-uSnow*.62,.95-uSnow*.5,n+.12),0.,1.); }
vec3 snowed(vec3 c,float k){ vec3 s=SNOW*(.93+.1*vn(vW.xz*7.)); if(uDetail>.5) s*=1.+.09*step(.985,h21(floor(vW.xz*38.)))*exp(-length(vW-cameraPosition)*.09); return mix(c,s,k); }
vec3 look(vec3 c,vec3 clay,vec3 ink){return uLook<.5?c:uLook<1.5?mix(clay,c,.12):ink;}`;

/** Snow on whatever faces the sky, for materials that do not place it themselves. `snow` is [how level it must be, how much stays]. */
const settle = (snow) => (snow ? `{ vec3 wn_=inverseTransformDirection(normalize(vNormal),viewMatrix); diffuseColor.rgb=snowed(diffuseColor.rgb,lying(wn_.y,${snow[0].toFixed(2)})*${snow[1].toFixed(2)}); }` : '');
function patch(m, key, { vHead = '', vBody = '', fHead = '', fColor = '', fEmit = '', snow = null }) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${vHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vBody}\nvec4 wp_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp_=instanceMatrix*wp_;\n#endif\nvW=(modelMatrix*wp_).xyz;`);
    if (key === 'leafy') s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}${fHead}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 emit_=vec3(0.);\n${fColor}\n${settle(snow)}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=emit_;\n${fEmit}`);
  };
  m.customProgramCacheKey = () => key; return m;
}

export function groundMaterial(map) {
  return patch(new THREE.MeshLambertMaterial({ map }), 'ground', { fHead: 'uniform sampler2D uGrain;', fColor: /* glsl */`
    vec3 g=diffuseColor.rgb; float dist=length(vW-cameraPosition);
    // paving is painted in one exact grey (GROUNDS.plaza in chunk-worker.js), which is how it is told from everything else
    vec2 hue_=g.gb/max(g.r,.01); float slab=(1.-smoothstep(.012,.03,abs(hue_.x-.95)))*(1.-smoothstep(.02,.045,abs(hue_.y-.833)))*smoothstep(.25,.31,g.r)*(1.-smoothstep(.5,.58,g.r)), joint=0.;
    if(slab>.01&&dist<70.){ vec2 q_=abs(fract(vW.xz*.5+.5)-.5)*2.; float w_=.014+dist*.0011; joint=slab*(1.-smoothstep(w_*.5,w_*1.4,min(q_.x,q_.y)))*min(1.,.03/w_)*(1.-smoothstep(35.,70.,dist)); g*=1.+slab*(h21(floor(vW.xz*.5+.5))-.5)*.16*(1.-smoothstep(35.,70.,dist)); g*=1.-joint*.5; }
    float water=smoothstep(.03,.09,g.b-g.r)*smoothstep(.0,.03,g.b-g.g); float grass=smoothstep(.01,.05,g.g-g.b)*(1.-water);
    g=mix(g,vec3(dot(g,vec3(.3,.6,.1)))*vec3(1.02,1.,.86),grass*.38); float n1=vn(vW.xz*.045), n2=vn(vW.xz*.6), n3=uDetail>.5?mix(.5,vn(vW.xz*5.),exp(-dist*.025)):.5, near=exp(-dist*.02);
    g*=mix(vec3(1.),vec3(.72+.5*n1,.8+.34*n1,.72+.4*n1),grass); float hi_=max(g.r,max(g.g,g.b)),sat_=(hi_-min(g.r,min(g.g,g.b)))/max(hi_,.01),lawn=grass*smoothstep(.24,.42,sat_),soil=smoothstep(.2,.4,sat_)*(1.-lawn);
    vec3 d1=texture2D(uGrain,vW.xz*.55).rgb-.5,d2=texture2D(uGrain,mat2(.8,.6,-.6,.8)*vW.xz*.21+.37).rgb-.5; float f1=uDetail*(1.-smoothstep(25.,90.,dist)),bl=d1.r*1.15+d2.r*.75;
    g*=1.+(n2-.5)*.22*grass+(n3-.5)*.12*near; g*=1.+f1*(1.-water)*(lawn*bl+soil*(d1.g*.8+d2.g*.7)+(1.-lawn)*(1.-soil)*(d1.b*.55+d2.b*.3)); g=mix(g,g*vec3(1.14,1.05,.72),f1*lawn*smoothstep(.05,.5,bl));
    vec3 V=normalize(cameraPosition-vW); float fr=pow(1.-clamp(V.y,0.,1.),4.);
    vec2 rp=vec2(vn(vW.xz*.35+uTime*.35)-.5,vn(vW.zx*.35-uTime*.3)-.5)*.16; vec3 N=normalize(vec3(rp.x,1.,rp.y)); float sp=pow(max(dot(reflect(-V,N),uSun),0.),160.);
    vec3 wc=mix(vec3(.012,.045,.05),uSky*.75,.12+.75*fr); g=mix(g,vec3(0.),water); emit_+=water*(wc*(1.-uNight*.4)+sp*(1.-uNight)*1.2);
    g*=1.-uWet*.3*(1.-water);
    if(uSnow>.01&&uLook<1.5){ float drift=vn(vW.xz*.09)*.6+vn(vW.xz*.42)*.4,fine=n3*.5+vn(vW.xz*1.9)*.5; float cover=smoothstep(.56-uSnow*.5,.98-uSnow*.46,drift*.62+fine*.38+.06); float tips=lawn*f1*smoothstep(.12,.55,bl)*(1.1-.45*uSnow); float paved=(1.-grass)*(1.-soil); cover*=1.-paved*(.42+.4*smoothstep(.2,.08,dot(g,vec3(.33)))*(1.-min(1.,uSnow-.6))); { float trod=smoothstep(.3,.72,vn(vW.xz*.16+7.)*.6+vn(vW.xz*.9)*.4); cover*=1.-slab*(1.-clamp(uSnow-.6,0.,1.))*(.35+.6*trod); cover*=1.-joint*.55; } cover*=1.-clamp(tips,0.,.85); g=snowed(g,clamp(cover,0.,.96)*(1.-water)); }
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
    if((ty<3.||ty==6.)&&uDetail>.5&&dist<110.){ // years of use; widths are in metres and soften by the size of a pixel, because derivatives are undefined inside a branch
      float px=.004+dist*.0016,far=smoothstep(110.,60.,dist),road=floor(vM.y+.5),on=ty==6.?1.:smoothstep(0.,1.,vM.x); c*=1.+(.85*vn(vW.xz*.021+11.)-.15)*far; c*=1.+(h21(floor(vW.xz*60.))-.5)*.55*exp(-dist*.2);
      float k=floor(v/23.),a=h21(vec2(k,road+3.)),b=h21(vec2(k,road+57.)),q=max(abs(u-(a*2.9-floor(a*2.9)-.5)*1.7*(hw-1.4))-(.45+.8*b),abs(v-k*23.-11.5-(b-.5)*12.)-(.7+2.4*fract(b*7.3))),pt=step(a,.4)*on*far; // a cut dug for a pipe and filled again
      c*=1.-.24*smoothstep(px,-px,q)*pt; c*=1.-.45*smoothstep(.035+px,.035-px,abs(q))*pt*smoothstep(50.,20.,dist);
      vec2 cp=vW.xz*.13+vec2(vn(vW.xz*1.7),vn(vW.xz*1.7+31.))*.09; float c0=vn(cp),cg=length(vec2(vn(cp+vec2(.04,0.))-c0,vn(cp+vec2(0.,.04))-c0))/.04*.13,cr=abs(c0-.5)/max(cg,.02),old=smoothstep(.3,.52,vn(vW.xz*.017+40.)); // cracks sealed with tar
      float kt=floor(v/13.),ct=abs(v-kt*13.-6.5-(vn(vec2(u*.9,kt))-.5)*1.1); cr=min(cr,ct+step(h21(vec2(kt,road+91.)),.6)*9.);
      c*=1.-.5*smoothstep(.028+px,.028-px*.5,cr)*old*exp(-dist*.035);
      float km=floor(v/67.),m=h21(vec2(km,road+23.)),d=length(vec2(u-(m>.25?1.:-1.)*min(1.7,hw*.4),v-km*67.-33.)),mh=ty<3.?step(m,.5)*on*smoothstep(60.,35.,dist):0.; vec2 g=abs(fract(vec2(u,v)*11.)-.5); // iron covers
      c=mix(c,vec3(.105,.1,.095),smoothstep(.5+px,.5-px,d)*mh*.6); c=mix(c,vec3(.06,.055,.052)*(.75+.7*step(.3,max(g.x,g.y))),smoothstep(.34+px,.34-px,d)*mh); c*=1.-.6*smoothstep(.014+px,.014-px*.5,abs(d-.35))*mh; ma*=1.-.6*smoothstep(.4,.3,d)*mh;
      ma*=1.-.42*smoothstep(.5,.72,vn(vW.xz*2.1)*.6+vn(vW.xz*9.)*.4)*far; } // paint worn by tyres
    c=mix(c,mk,ma*(.82+.18*n2)); c*=1.-uWet*.42;
    if(uSnow>.01&&uLook<1.5){ float edge=ty<3.||ty==6.?smoothstep(hw-1.5,hw-.15,abs(u)):0., sn=vn(vW.xz*1.3)*.6+vn(vW.xz*6.)*.4, heavy=clamp((uSnow-1.)*1.5,0.,1.); float k=ty<3.?edge*smoothstep(.45,.75,sn+.12)*.8+heavy*smoothstep(.2,.7,sn+.2)*.75:ty==6.?.18+edge*.5+heavy*.4:smoothstep(.42,.8,sn+.1)*(.5+.4*heavy); c=snowed(c*(1.-.12*uSnow*(ty<3.?1.:0.)),clamp(k,0.,.93)*(ty==4.?.45:1.)); }
    float rl=ty<3.||ty==6.?1.:0.; diffuseColor.rgb=look(c,mix(vec3(.4),vec3(.8),ma),vec3(.01,.05,.12)); if(uLook>1.5) emit_=vec3(.05,.3,.42)*(band(abs(u),hw-.08,.06)*step(-5.,vM.x)*rl*.9+ma*.6); 
    if(uLook<.5&&uWet>.1){ vec3 V=normalize(cameraPosition-vW); float pud=smoothstep(.5,.75,vn(vW.xz*.22)); emit_+=uSky*uWet*(.03+.4*pow(1.-clamp(V.y,0.,1.),5.))*(.4+.6*pud); }` });

export const buildingMaterial = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.FrontSide }), 'building', {
  vHead: 'attribute vec4 bd;attribute vec2 be;varying vec4 vB;varying vec2 vE;', vBody: 'vB=bd;vE=be;', fHead: 'uniform vec4 uShop;varying vec4 vB;varying vec2 vE;',
  fColor: /* glsl */`
    if(uShop.w<2.){ vec2 q_=vW.xz-uShop.xy; float a_=q_.x*uShop.w-q_.y*uShop.z,b_=q_.x*uShop.z+q_.y*uShop.w; if(abs(a_)<6.45&&b_<.9&&b_>-9.7&&vW.y>12.&&vW.y<17.85) discard; } // the bike shop stands here (bikeshop.js)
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
    } else if(s==20.){ float a=fwidth(vW.y)+.001; c*=.82+.36*vn(vW.xz*2.6); c*=1.-.2*smoothstep(.03,0.,abs(fract(vW.y/.14)*.14-.015))*smoothstep(.1,.02,a); c=mix(c,c*vec3(.75,1.05,.6),smoothstep(.55,.9,vn(vW.xz*.3+sd*9.))*.4);
      vec3 rn=inverseTransformDirection(normalize(vNormal),viewMatrix); float slope=length(rn.xz); if(slope>.08&&uDetail>.5){ vec2 al=vec2(-rn.z,rn.x)/slope; float w=dot(vW.xz,al),r=floor(vW.y/.14),tab=floor(w/.32+.5*mod(r,2.)+.3*h21(vec2(r,9.))),f=exp(-dist*.028); c*=1.+(h21(vec2(tab,r))-.5)*.5*f; c*=1.-.35*smoothstep(.016+dist*.0012,.004,abs(fract(w/.32+.5*mod(r,2.)+.3*h21(vec2(r,9.)))-.5)*-.32+.16)*exp(-dist*.07); c*=1.-.2*smoothstep(.45,.8,vn(vec2(w*.9,vW.y*.25+sd*7.)))*f; } } // single shingles, and streaks where the rain runs
    else if(s==21.){ c*=.85+.25*vn(vW.xz*.5); c*=1.+(h21(floor(vW.xz*24.))-.5)*.4*exp(-dist*.09)*uDetail; float pond=vn(vW.xz*.19+sd*31.); c*=1.-.22*smoothstep(.6,.66,pond)+.1*smoothstep(.05,.0,abs(pond-.6)); } // gravel, and rings left by standing water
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
      if(uDetail>.5&&(s==22.||s==29.||s==23.)){ float nf=exp(-dist*.1); c*=1.+(vn(vec2(u,v)*26.)-.5)*.22*nf+(vn(vec2(u,v)*7.)-.5)*.1*fade; // grain
        if(s!=23.&&L>5.){ float pw=L/max(1.,floor(L/(s==22.?2.6:5.2)+.5)),px=.004+dist*.0012,ju=abs(fract(u/pw+.5)-.5)*pw,jv=abs(fract(v/(s==22.?1.3:3.4)+.5)-.5)*(s==22.?1.3:3.4); float j=max(smoothstep(.011+px,.011-px*.4,ju)*step(.2,u)*step(u,L-.2),smoothstep(.011+px,.011-px*.4,jv)*step(.3,v)); c*=1.-.34*j*exp(-dist*.02); c*=1.+(h21(vec2(floor(u/pw),floor(v/(s==22.?1.3:3.4))+sd*91.))-.5)*.07; // joints between pours or panels
          if(s==22.){ vec2 t=vec2(abs(fract(u/pw)-.5)*pw-pw*.28,abs(fract(v/1.3)-.5)*1.3-.32); c*=1.-.4*smoothstep(.024+px,.02-px*.4,length(t))*nf; } } }
      if(s!=31.&&uDetail>.5&&H>2.){ float run=vn(vec2(u*2.6+sd*17.,v*.16)); c*=1.-.17*smoothstep(.5,.85,run)*smoothstep(H*.15,H,v)*exp(-dist*.012); c=mix(c,c*vec3(.7,.66,.58),smoothstep(.75,.0,v+.5*vn(vec2(u*3.,sd*5.)))*.5); } // rain marks under the eaves, mud splashed at the foot
      if(s!=31.){ c*=.93+.12*vn(vec2(u*.35+vW.x*.1,v*.5)); c*=.78+.22*smoothstep(-.1,1.1,v); c*=1.-.3*smoothstep(H-.75,H-.05,v)*step(v,H+.05); } }
    diffuseColor.rgb=look(c*(1.-uWet*.1),s>=20.&&s<22.?vec3(.8,.79,.76):mix(vec3(.88,.87,.84),vec3(.5),win*.5),vec3(.006,.03,.075)); if(uLook>1.5) emit_=vec3(.12,.5,.7)*(s<12.?max(trim+win*.12,max(band(v,H,.07),max(band(u,0.,.06),band(u,L,.06))))*.8:s==31.?.3:s==30.?trim*.6+.1:s>=22.?max(band(v,H,.07),max(band(u,0.,.06),band(u,L,.06)))*.8:.0)+vec3(.0,.012,.02); else if(uLook>.5) emit_*=.6;
    { vec3 wn_=inverseTransformDirection(normalize(vNormal),viewMatrix); float up=wn_.y,roof=s==20.||s==21.?1.:0.; diffuseColor.rgb=snowed(diffuseColor.rgb,lying(up,.45)*mix(.72,.93,roof)); }` });

// 'car' is for shapes from simpleCar only: its `paint` attribute keeps the car's colour off glass, lamps and tyres.
export const propMaterial = ({ key = '' } = {}) => patch(new THREE.MeshLambertMaterial({ vertexColors: true }), `prop${key}`, { snow: [0.6, 0.8], fColor: 'vec3 c=diffuseColor.rgb; diffuseColor.rgb=look(c,mix(vec3(.75,.74,.71),c,.2),vec3(.02,.1,.17)); if(uLook>1.5) emit_=vec3(.01,.05,.08);', ...(key === 'car' && { vHead: 'attribute float paint;', vBody: '\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb=mix(color.rgb,vColor.rgb,paint);\n#endif\n' }) });
// Lamp arms differ in length: the instance's z scale moves the lamp head out without stretching the pole.
const ARM = (pole) => `#ifdef USE_INSTANCING\nfloat ak_=length(instanceMatrix[2].xyz);transformed.z=${pole ? 'position.z<.3?position.z/ak_:' : ''}(position.z-2.)/ak_+2.;\n#endif`;
export const lampMaterial = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'lamp', { snow: [0.6, 0.9], vBody: ARM(true), fColor: 'vec3 c=diffuseColor.rgb; diffuseColor.rgb=look(c,vec3(.75,.74,.71),vec3(.02,.1,.17)); if(uLook>1.5) emit_=vec3(.01,.05,.08);' });
export const reachOut = (vertexShader) => vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${ARM(false)}`);
// Sign faces and street names pick their atlas cell from an instance attribute. Backs are bare aluminium; faces return headlight at night.
const CELL = 'attribute float cell;', cellBody = (cols, rows, flip) => `vMapUv=vec2((mod(cell,${cols}.)+uv.x)/${cols}.,${flip ? `1.-(floor(cell/${cols}.)+1.-uv.y)/${rows}.` : `(floor(cell/${cols}.)+1.-uv.y)/${rows}.`});`;
export const signMaterial = (map, cols, rows) => patch(new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.5 }), 'sign', { vHead: CELL, vBody: cellBody(cols, rows, true), fColor: 'vec3 c=gl_FrontFacing?diffuseColor.rgb:vec3(.34,.35,.35); diffuseColor.rgb=look(c,mix(vec3(.75),c,.45),c*.35)*(1.-.75*uNight); emit_=gl_FrontFacing?c*(uLook>1.5?.35:.09+uNight*.1):vec3(0.);' });
export const bladeMaterial = (map, cols, rows) => patch(new THREE.MeshLambertMaterial({ map }), 'blade', { vHead: CELL, vBody: cellBody(cols, rows, false), fColor: 'float mk_=smoothstep(.25,.75,diffuseColor.r); vec3 c=mix(vec3(.0,.105,.05),vec3(.82),mk_); diffuseColor.rgb=look(c,mix(vec3(.75),c,.4),c*.4)*(1.-.75*uNight); emit_=c*(uLook>1.5?.35:.09+uNight*.1);' });
/** Shop name boards: lit from inside after dark. */
export const shopMaterial = (map) => patch(new THREE.MeshLambertMaterial({ map }), 'shop', { fColor: 'vec3 c=diffuseColor.rgb; float l_=dot(c,vec3(.3,.6,.1)); diffuseColor.rgb=look(c,mix(vec3(.75),c,.45),vec3(.01,.05,.1)); emit_=uLook>1.5?vec3(.12,.5,.7)*l_*.75:c*uNight*(.25+1.1*l_);' });
// Picks the leaf picture for a card: fir branches are 100 and up, broad leaves 1 to 50, trunks 0. Thinner far away, where the picture blurs, so crowns do not go bald.
const LEAF = `uniform sampler2D uLeaves,uTwigs; varying vec3 vLeaf;
vec2 leaf_(float far){ if(vLeaf.z>199.){ vec2 p=clamp(vLeaf.xy*.5+.5,.006,.994); bool w=vLeaf.z>299.; vec4 b=texture2D(uTwigs,vec2(p.x*.5+(w?.5:0.),p.y)); return vec2(b.r-(w?mix(.4,.2,far):mix(.42,.17,far)),.35+b.g*.45); } bool fir=vLeaf.z>99.; vec2 q=vLeaf.xy; float flip=step(.5,fract(vLeaf.z*.5+.25)); if(!fir){ if(flip>.5)q=q.yx; if(fract(vLeaf.z*.25+.1)>.5)q.x=-q.x; q=q*.5+.5; } else { q.y=(flip>.5?-q.y:q.y)*.5+.5; }
q=clamp(q,.004,.996); vec4 t=texture2D(uLeaves,vec2(q.x*.5+(fir?0.:.5),q.y)); return vec2(t.r-mix(.5,.26,far),t.g); }`;
/** Shadows of nearby trees have gaps between the leaves too. */
export const leafShadow = () => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.uniforms.uLeaves = U.uLeaves; s.uniforms.uTwigs = U.uTwigs; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 leaf;varying vec3 vLeaf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf=leaf;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${LEAF}`).replace('#include <map_fragment>', 'if(vLeaf.z>.5&&leaf_(.5).x<0.) discard;'); }; m.customProgramCacheKey = () => 'leafshadow'; return m; };
/** `leafy` cuts the cards of nearby crowns into leaves. */
export const treeMaterial = (leafy) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: leafy ? THREE.DoubleSide : THREE.FrontSide }), leafy ? 'leafy' : 'tree', {
  vBody: `${leafy ? 'vLeaf=leaf;' : ''}vTop=step(.02,color.g-color.r);\n#ifdef USE_INSTANCING\nfloat ph_=instanceMatrix[3].x*.3+instanceMatrix[3].z*.2;transformed.x+=sin(uTime*1.3+ph_)*.012*position.y*position.y;\n#endif`,
  vHead: `uniform float uTime;varying float vTop;${leafy ? 'attribute vec3 leaf;varying vec3 vLeaf;' : ''}`, fHead: `varying float vTop;${leafy ? LEAF : ''}`,
  fColor: `float sh_=1.; ${leafy ? `float dc_=length(vW-cameraPosition); if(vLeaf.z>.3&&dc_<(vLeaf.z<.5?14.:5.)) discard; if(vLeaf.z<.3) sh_=.55+.55*vn(vec2(vW.x+vW.z,vW.x-vW.z)*13.+vec2(0.,vW.y*.6))+.35*vn(vec2((vW.x+vW.z)*30.,vW.y*5.)); else if(vLeaf.z<.5) sh_=.5;
    if(vLeaf.z>.5){ vec2 l_=leaf_(smoothstep(25.,140.,dc_)); if(l_.x<0.) discard; sh_=.3+1.25*l_.y; }` : ''}
    vec3 c=diffuseColor.rgb*(.8+.4*vn(vW.xz*1.7+vW.y*2.1))*sh_; diffuseColor.rgb=look(c,vec3(.55,.6,.52),vec3(.0,.045,.05)); if(uLook>1.5) emit_=vec3(.0,.05,.045);
    if(uSnow>.01&&uLook<1.5&&vTop<.5${leafy ? '&&vLeaf.z>199.' : '&&false'}){ float n=vn(vec2(vW.x+vW.z,vW.y*2.)*3.)*.6+vn(vW.xz*7.+vW.y*5.)*.4; diffuseColor.rgb=snowed(diffuseColor.rgb,smoothstep(.62-uSnow*.16,.8-uSnow*.1,n)*(.3+.3*min(uSnow,2.))); }
    if(uSnow>.01&&uLook<1.5&&vTop>.5){ vec3 wn_=inverseTransformDirection(normalize(vNormal),viewMatrix); float n=vn(vec2(vW.x+vW.y*.7,vW.z-vW.y*.6)*2.3)*.6+vn(vec2(vW.x-vW.y,vW.z+vW.y)*6.)*.4; diffuseColor.rgb=snowed(diffuseColor.rgb,smoothstep(.12,.75,wn_.y)*smoothstep(.72-uSnow*.3,.95-uSnow*.3,n)*(.45+.4*min(uSnow,1.5))); }` });

/** Benches, planters, canopies and other built things on the campuses: concrete, wood and steel with a little grain. */
export const siteMaterial = (key = 'site', snow = [0.55, 0.86]) => patch(new THREE.MeshLambertMaterial({ vertexColors: true }), key, { snow, fEmit: key === 'site' ? '' : 'totalEmissiveRadiance+=diffuseColor.rgb*flood()*.62;', fColor: 'vec3 c=diffuseColor.rgb; float d_=exp(-length(vW-cameraPosition)*.045); c*=1.+d_*uDetail*((vn(vec2(vW.x+vW.z,vW.y*3.)*4.)-.5)*.22+(vn((vW.xz+vW.y)*23.)-.5)*.16); c*=.9+.12*vn(vW.xz*.8+vW.y); { float woody=smoothstep(.04,.12,c.r-c.b)*smoothstep(.0,.03,c.r-c.g)*step(c.r,.5)*step(c.r-c.g,.2); vec2 gr=vec2((vW.x+vW.z)*3.,vW.y*46.); float line=vn(gr+vn(vW.xz*2.)*2.); c*=1.+woody*d_*uDetail*(line-.5)*.55; float grit=smoothstep(.09,.0,abs(c.r-c.b))*smoothstep(.12,.3,c.r); c*=1.+grit*d_*uDetail*((vn(vW.xz*14.+vW.y*11.)-.5)*.3+(vn((vW.xz-vW.y)*61.)-.5)*.2); } float lit_=step(.97,diffuseColor.r)*step(.8,diffuseColor.g)*step(diffuseColor.b,.72); diffuseColor.rgb=look(c,mix(vec3(.75,.74,.71),c,.2),vec3(.02,.1,.17)); if(uLook>1.5) emit_=vec3(.01,.05,.08); emit_+=lit_*vec3(1.,.72,.36)*(.12+uNight*1.5);' });
/** The same under a roof, where no snow settles. */
export const dryMaterial = () => siteMaterial('dry', null);
/** Artificial turf: upright fibres seen close, dark rubber between them, paint that is only on the tips. Snow is ploughed off it. */
export const turfMaterial = (map) => patch(new THREE.MeshLambertMaterial({ map }), 'turf', { fColor: 'vec3 c=diffuseColor.rgb; float d_=exp(-length(vW-cameraPosition)*.09)*uDetail; float b_=h21(floor(vW.xz*vec2(210.,64.)))*.6+h21(floor(vW.xz*vec2(70.,230.)))*.4; c*=1.+d_*(b_-.5)*.8; c=mix(c,vec3(.03,.032,.03),d_*step(.86,vn(vW.xz*90.))*.5); c*=.93+.13*vn(vW.xz*.35)+.05*vn(vW.xz*2.3); float ice=lying(1.,.3)*smoothstep(.62,.9,vn(vW.xz*.7)*.6+vn(vW.xz*4.1)*.4); c=mix(c,SNOW,ice*.22); diffuseColor.rgb=look(c,mix(vec3(.62,.7,.6),c,.35),vec3(.0,.06,.07)+step(.6,c.r)*vec3(.05,.25,.35));', fEmit: 'totalEmissiveRadiance+=diffuseColor.rgb*flood()*.8;' });
/** Helmets, pads, numbers and other things in the stadium that are drawn many times. */
export const gearMaterial = (o, key, more = {}) => patch(new THREE.MeshLambertMaterial(o), key, { fColor: 'diffuseColor.rgb=look(diffuseColor.rgb,vec3(.75,.74,.71),vec3(.02,.12,.2));', fEmit: 'totalEmissiveRadiance+=diffuseColor.rgb*flood()*.6;', ...more });
/** Lettering and pictures on flat cards, tinted per corner; they glow a little after dark like lit signs. */
export const cardMaterial = (map) => patch(new THREE.MeshLambertMaterial({ map, vertexColors: true, transparent: true, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'card', { fColor: 'emit_=diffuseColor.rgb*uNight*.55;' });
/** Low plants: blades and small leaves that move a little in the wind. */
export const plantMaterial = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'plant', { vHead: 'uniform float uTime;', vBody: '#ifdef USE_INSTANCING\nfloat ph_=instanceMatrix[3].x*.7+instanceMatrix[3].z*.5;transformed.x+=sin(uTime*1.7+ph_)*.05*position.y*position.y;\n#endif', fColor: 'vec3 c=diffuseColor.rgb*(.8+.4*vn(vW.xz*2.1)); diffuseColor.rgb=look(c,vec3(.55,.6,.52),vec3(.0,.045,.05)); if(uLook>1.5) emit_=vec3(.0,.05,.045);', snow: [0.35, 0.34] });

// ------------------------------------------------------------ sky
export const TIMES = {
  day: { label: 'Clear day', top: '#3f7fc4', hor: '#c3d9e6', sun: '#fff1d8', si: 3.0, hemi: ['#d3e3f2', '#8c8a78', 2.1], dir: [0.45, 0.78, 0.42], night: 0, wet: 0, cloud: 0.42, fog: 1, exp: 0.95 },
  golden: { label: 'Golden hour', top: '#4a6fa5', hor: '#f3b983', sun: '#ffb066', si: 3.2, hemi: ['#c3c8dc', '#8a7460', 1.75], dir: [-0.86, 0.24, -0.3], night: 0.35, wet: 0, cloud: 0.55, fog: 1, exp: 1 },
  rain: { label: 'Seattle drizzle', top: '#7d8a93', hor: '#b3bdc2', sun: '#dfe8ee', si: 0.75, hemi: ['#c9d4da', '#6a6f66', 1.95], dir: [0.3, 0.9, 0.2], night: 0.22, wet: 1, cloud: 1, fog: 0.5, exp: 0.95 },
  night: { label: 'Night', top: '#050a18', hor: '#1c2740', sun: '#9db4e0', si: 0.9, hemi: ['#5a70a6', '#2b2d38', 1.7], dir: [-0.4, 0.7, 0.5], night: 1, wet: 0, cloud: 0.35, fog: 0.8, exp: 1.3 },
};
export function makeSky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { ...U, top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, cloud: { value: 0.4 } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=vec4(p.xy,.5*p.w,p.w);}',
    fragmentShader: `varying vec3 d;uniform vec3 top,hor,sunC,uSun;uniform float cloud,uTime,uNight,uLook;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+7.)*.15+n(p*9.+1.)*.08;}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(1.-exp(-y*3.4),.9));float s=max(dot(v,uSun),0.);c+=sunC*(pow(s,900.)*4.+pow(s,24.)*.22*(1.-uNight*.7));
      if(v.y>.01){vec2 p=v.xz/(v.y+.12)*1.1+uTime*.006;float k=smoothstep(1.-cloud*.72,1.35-cloud*.6,fb(p)+.28)*smoothstep(.01,.2,v.y);vec3 cc=mix(hor*1.08,mix(sunC,vec3(1.),.6)*mix(.95,.1,step(.9,uNight)),.55);c=mix(c,cc*(.8+.3*fb(p*2.+4.)),k*.85);if(uNight>.9)c+=step(.9975,h(floor(v.xz/(v.y+.3)*260.)))*(1.-k)*.7;}
      if(uLook>1.5)c=mix(vec3(.004,.02,.05),vec3(.01,.045,.1),pow(1.-y,6.));else if(uLook>.5)c=mix(vec3(.84,.83,.8),vec3(.7,.74,.78),y);
      gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); s.frustumCulled = false; s.renderOrder = -20; return s;
}
