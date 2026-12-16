// The woven denim and the inner silk flower, ported from versions/plate-morph.html (its "Woven indigo" look, with the
// shared knot). These replace the particle plates on the page: eight cut panels of real indigo twill, each with a
// lining, a bound rim, loose lint and long running stitches, drape round the core and gather at a knot behind it. The
// panels morph between the states (Off: wrapped close, Working: open). Inside them, four whorls of luminous silk petals
// unfurl as she opens.
//
// Coordinates are plate-morph's own: the shell is about 1.2 across, z points at the viewer. The group is scaled to
// Rosie's stage by the caller. Everything here writes 0 to alpha (the stage reads alpha as extra plate bloom).
import * as THREE from 'three';
import { ADDITIVE, LAYER, HIDE_GLSL } from './common.js';
import { plateViewMaterial } from './plates.js';

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** The layer the denim is drawn on for its own shadow map (not used by the stage). */
const SHADOW_LAYER = 1;
const TIED = true;

// ---------------------------------------------------------------- parameters (plate-morph's slider defaults; the Tune
// panel's Denim page sets them every frame, see update)
const P = {
  // cut
  length: 1.15, width: .42, taper: 1.35, tipLen: .5, baseAng: 82, lean: 20, thick: .028, hem: .6,
  // fabric motion
  growth: 1, softness: .85, tempo: 1, gap: .12, variation: 0, drift: .3, sAmt: 1,
  // look
  top: .9, gain: .22, twill: .55, sheen: .45, rim: .7, stitchLen: 1.25, stitch: 1, white: 1,
};
/** The shape each state morphs to (plate-morph's Off, Idle and Working). */
export const DENIM_STATES = {
  off:     { open: 0,   curl: 1.8, tipCurl: -.3,  twist: .05, cup: .38, core: .12, breath: .09 },
  idle:    { open: .08, curl: 1.7, tipCurl: -.3,  twist: .05, cup: .32, core: .5,  breath: .5 },
  working: { open: .45, curl: 1.5, tipCurl: .2,   twist: 0,   cup: .3,  core: .95, breath: .78 },
};
const SHAPE_KEYS = Object.keys(DENIM_STATES.idle);
// the Tune panel's keys (brain/schema.js, Denim page) for each parameter
const STATE_MAP = { growth: 'denimGrowth', softness: 'denimSoftness', tempo: 'denimTempo', gap: 'denimGap', variation: 'denimVariation', drift: 'denimDrift' };
const SHAPE_MAP = { open: 'denimOpen', curl: 'denimCurl', tipCurl: 'denimTipCurl', twist: 'denimTwist', cup: 'denimCup', core: 'denimLight', breath: 'denimBreath' };
const BUILD_MAP = { length: 'denimLength', width: 'denimWidth', taper: 'denimTaper', tipLen: 'denimTipLen', baseAng: 'denimBaseAng', lean: 'denimLean',
  thick: 'denimThick', hem: 'denimHem', top: 'denimTop', gain: 'denimGain', twill: 'denimTwill', sheen: 'denimSheen', rim: 'denimRim',
  stitchLen: 'denimStitchLen', stitch: 'denimStitch', white: 'denimStitchColour' };

// When each panel starts its move between states, and a fixed random offset per panel (scaled by Variation)
const DELAY = [0, 3, 6, 1, 4, 7, 2, 5];
const JIT = DELAY.map((_, i) => { const r = rng(i * 31 + 7); return { az: r() * 2 - 1, len: r() * 2 - 1, wid: r() * 2 - 1, lean: r() * 2 - 1, curl: r() * 2 - 1, tip: r() * 2 - 1 }; });

// Silhouette studies in the 582-unit coordinate system of concept 31. Each hem is two connected cubic Beziers from
// the folded root to the point; then start, mid and end depth, crown, and the opening direction.
const CUTS = [
  [[188,473,150,430,168,353,245,331,302,314,381,321,396,270],
   [241,480,221,449,277,402,326,384,378,367,410,336,396,270], 24,157,122,29, 0,1],
  [[298,87,252,95,232,153,269,192,285,212,311,230,336,249],
   [243,105,215,121,158,172,184,203,209,231,283,237,336,249], 22,155,131,24, -.35,-1],
  [[121,402,89,378,74,291,111,255,148,220,218,232,258,271],
   [160,433,133,393,141,346,175,310,196,287,226,272,258,271], 4,103,116,24,-1,-.28],
  [[508,298,523,264,463,201,420,188,380,176,343,190,317,218],
   [430,301,414,270,420,258,411,246,382,222,353,214,317,218], 19,104,121,21,1,-.35],
  [[413,246,475,282,476,344,422,370,381,390,355,393,344,429],
   [475,232,547,312,498,380,456,398,413,417,370,419,344,429], -33,53,94,16,1,.62],
  [[181,190,194,117,270,77,315,89,374,104,420,137,459,214],
   [214,219,251,181,293,145,337,137,390,126,431,163,459,214], -38,49,12,16,.55,-1],
  [[138,369,153,438,225,484,279,463,333,442,384,489,466,420],
   [114,354,119,447,229,504,286,518,325,527,383,502,466,420], -55,34,11,18,.48,1],
  [[144,350,68,310,92,211,137,183,165,164,203,143,249,131],
   [145,385,110,310,120,241,150,206,176,176,207,146,249,131], -54,11,-22,13,-1,-.6],
];
// The open pose uses different outlines rather than stretching the narrower inside edge past its neighbour.
const WORKING_CUTS = [
  [[181,509,149,476,198,411,254,396,300,382,369,402,399,372], [241,541,219,511,260,476,302,444,351,409,383,407,399,372]],
  [[289,53,247,60,225,96,222,127,221,146,224,162,231,178],    [246,66,210,86,151,121,176,145,192,159,213,167,231,178]],
  [[102,461,53,425,29,346,83,319,128,292,191,315,232,323],    [141,424,113,407,104,391,129,374,158,345,194,327,232,323]],
  [[489,224,477,180,445,139,407,130,372,122,346,139,322,164], [468,241,453,201,426,178,399,162,376,149,346,147,322,164]],
  [[499,210,529,282,455,275,408,303,380,320,369,344,364,372], [509,371,502,323,444,325,413,337,391,345,376,357,364,372]],
  [[151,152,175,102,230,62,270,53,309,45,346,67,369,99],      [167,168,211,129,255,86,289,72,320,60,347,80,369,99]],
  [[266,551,264,506,307,453,350,451,389,448,426,489,474,420], [276,557,314,510,349,509,383,498,431,489,458,460,474,420]],
  [[79,306,30,263,58,204,95,165,134,126,194,145,222,216],     [99,305,74,259,71,216,99,194,128,171,192,188,222,216]],
];
function hemPoint(c, t) {
  const i = t < .5 ? 0 : 6, b = 2 * t - i / 6, a = 1 - b;
  const axis = k => a * a * a * c[k] + 3 * a * a * b * c[k + 2] + 3 * a * b * b * c[k + 4] + b * b * b * c[k + 6];
  return new THREE.Vector2(axis(i), axis(i + 1));
}
// A slow shared breath with a shorter gathering phase and a long release
const respiration = phase => Math.sin(phase + .23 * Math.sin(phase) + .17 * Math.cos(phase));

// ---------------------------------------------------------------- shaders
// Keep the glowing interior inside the deformed denim
const SHELL_GLSL = `
  uniform vec2 shellLimits;
  vec3 insideCloth(vec3 p){
    float limit=shellLimits.x, r=length(p);
    if(limit<=0. || r<=limit*.82) return p;
    float d=r-limit*.82;
    return p*((limit*.82+d/(1.+d/(.18*limit)))/r);
  }`;

const LINING_GLOW_VERT = `
  varying vec3 local,viewN;
  void main(){ local=position; viewN=normalMatrix*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const LINING_GLOW_FRAG = `
  varying vec3 local,viewN;
  uniform float uTime,uCore,uPower;
  void main(){
    vec3 p=normalize(local);
    float t=.31*uTime;
    float a=atan(p.y,p.x)+p.z*1.6+.15*sin(t+p.y*5.);
    float wave=sin(a*5.+t+.72*sin(3.*a-t+p.z*8.));
    float ridge=pow(.5+.5*wave,8.)*smoothstep(.1,.8,length(p.xy));
    float rim=1.-abs(normalize(viewN).z);
    vec3 base=mix(vec3(.051,.042,.092),vec3(.31,.065,.17),uCore);
    vec3 c=base*(.51+.34*wave)+ridge*vec3(.22,.12,.17);
    gl_FragColor=vec4(c*(.08+.31*uCore)*(1.-smoothstep(.25,.91,rim))*uPower,0.);
  }`;

const PETAL_VERT = SHELL_GLSL + `
  uniform float layer,count,uTime,unfurl;
  varying vec3 eye; varying vec2 leaf; varying float seed;
  void main(){
    float u=uv.x,v=uv.y*2.-1.;
    leaf=vec2(u,v);
    seed=float(gl_InstanceID)+layer*7.;
    float phase=uTime+seed*2.39;
    float wave=sin(phase-4.*u);
    float bell=pow(max(0.,sin(3.141593*u)),.82);
    float veil=step(2.5,layer);
    float reach=(.47+.314*layer-.24*veil)*(.96+.04*unfurl+.036*wave+.054*sin(seed*8.));
    float r=.014+reach*u;
    float a=float(gl_InstanceID)*6.283185/count+layer*1.93
      +(1.94+.23*sin(seed)+.65*veil)*pow(1.-u,2.)-.22*sin(5.5*u)-.41*u
      +.11*wave*u+.34*unfurl+.11*cos(seed*4.)+.15*sin(.35*uTime+layer);
    float w=reach*bell*(.16+.195*u+.14*veil);
    vec2 radial=vec2(cos(a),sin(a));
    float twist=(.75+.29*veil)*sin(4.5*u+.65*layer+.47*wave+.45*cos(seed));
    vec2 xy=radial*r+vec2(-radial.y,radial.x)*w*v*cos(twist);
    float z=.12-.12*layer+(.31+.19*(1.-unfurl))*sin(u*2.74)
      +(.36*step(1.5,layer)-.58*veil)*bell
      +w*(v*sin(twist)+.56*v*v+.09*sin(v*7.+u*8.+phase))
      +u*(.12*wave+.12*cos(seed*5.)+.16*unfurl);
    vec4 p=modelViewMatrix*vec4(insideCloth(vec3(xy,z)),1.);
    eye=p.xyz;
    gl_Position=projectionMatrix*p;
  }`;
const PETAL_FRAG = `
  varying vec3 eye; varying vec2 leaf; varying float seed;
  uniform float layer,uTime,uCore,uPower,uFlower;
  float line(float d,float w){ float aa=max(.0001,fwidth(d)); return (1.-smoothstep(0.,w+aa,abs(d)))*w/(w+.45*aa); }
  void main(){
    float u=leaf.x,v=leaf.y;
    float s=abs(v), edge=1.-s;
    vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
    float grazing=pow(1.-abs(dot(n,normalize(eye))),2.);
    float grain=sin(u*52.+seed+v*6.)*.012+sin(u*103.-v*11.)*.005;
    float mid=v+.046*sin(8.*u+seed)+grain;
    float branch=u*6.7-abs(mid)*1.23-.43*mid*mid+grain*3.+seed+.25*sin(15.*u+seed)+.25*v;
    float b=fract(branch+.5)-.5;
    float vein=line(mid,.014)+.84*line(b,.019)*(1.-s)+.49*line(fract(branch*2.-abs(mid)*2.7+.5)-.5,.024)*s*(1.-s);
    float shine=pow(.5+.5*sin(u*8.+v*3.1+seed+.57*uTime),5.);
    float pulse=.68+.32*cos(u*9.-uTime*2.3+seed);
    vec3 pearl=mix(vec3(1.,.22,.035),vec3(.69,.36,.95),smoothstep(.31,1.2,u+.14*layer));
    float veil=step(2.5,layer);
    vec3 c=pearl*(.049+.14*shine+.62*grazing+.32*exp(-edge*9.));
    c+=vec3(1.,.49,.12)*(.65+.65*pulse)*(2.6*vein+.21*exp(-abs(mid)*9.))*(1.-smoothstep(.76,1.,u))*(1.-.94*veil);
    c+=vec3(1.,.74,.65)*(.86*line(edge,.015)+.19*shine*shine);
    c+=vec3(1.,.46,.11)*.23*exp(-u*3.);
    c+=vec3(1.,.23,.025)*exp(-u*5.);
    c*=mix(vec3(.86,.43,.12),vec3(1.),smoothstep(.15,.83,u+.12*layer));
    float awake=smoothstep(.12,.48,uCore);
    c=mix(vec3(.39,.30,.48)*dot(c,vec3(.4,.45,.15)),c,awake);
    float transmission=mix(.92,.43*smoothstep(.32,.77,u),veil);
    gl_FragColor=vec4(c*uCore*uPower*uFlower*(.84-.065*layer)*smoothstep(.05,.49,u)*transmission,0.);
  }`;

const CLOTH_VERT = `
  attribute vec3 pattern; attribute vec2 grain;
  uniform mat4 lightVP;
  varying vec3 shadowPos, eyePos; varying vec2 textile; varying vec3 fabric, N; varying vec2 coord;
  void main(){
    shadowPos=(lightVP*modelMatrix*vec4(position,1.)).xyz*.5+.5;
    eyePos=(modelViewMatrix*vec4(position,1.)).xyz;
    textile=grain; fabric=pattern; coord=uv; N=normalMatrix*normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
// plate-morph's cloth, with the core's place in view space (and the group's scale) as uniforms instead of fixed numbers
const CLOTH_FRAG = `
  varying vec3 fabric,N; varying vec2 textile;
  uniform sampler2D dye,shadowDepth;
  uniform vec3 coreEye; uniform float uScale, uPower;
  varying vec3 shadowPos, eyePos; varying vec2 coord;
  uniform float light,weave,rim,thread,stitchLen,white,shine,top,gain,roll;
  float visibility(){
    float occ=0.; vec2 offset=vec2(.002,0.);
    for(int i=0;i<16;i++){
      float depth=texture2D(shadowDepth,shadowPos.xy+offset*sqrt(float(i)+.5)*2.).r;
      occ+=smoothstep(.004,.024,shadowPos.z-depth);
      offset=mat2(-.7374,.6755,-.6755,-.7374)*offset;
    }
    return 1.-occ*.046;
  }
  float hash(vec2 p){ vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  void main(){
    vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
    float u=coord.x, v=coord.y;
    float w=fabric.z, d=min(v,1.-v)*w;
    float aa=max(.42,.52*fwidth(d));
    vec2 st=textile/202.;
    vec2 du=dFdx(st), dv=dFdy(st);
    vec3 px=dFdx(eyePos), py=dFdy(eyePos);
    vec3 T=cross(py,n)*du.x+cross(n,px)*dv.x;
    vec3 B=cross(py,n)*du.y+cross(n,px)*dv.y;
    float norm=inversesqrt(max(max(dot(T,T),dot(B,B)),1.e-16));
    vec3 raw=texture2D(dye,st).rgb;
    float h=raw.g;
    vec2 stepUV=vec2(1.7/1254.,0.);
    vec2 gradient=vec2(texture2D(dye,st-stepUV).g-texture2D(dye,st+stepUV).g, texture2D(dye,st-stepUV.yx).g-texture2D(dye,st+stepUV.yx).g);
    vec3 yarnN=normalize(n+(T*gradient.x+B*gradient.y)*norm*weave*2.15);
    vec3 L=normalize(vec3(-.61,.83,1.));
    vec3 V=normalize(-eyePos);
    float key=clamp(.19+.81*dot(yarnN,L),0.,1.);
    float fibre=pow(1.-clamp(dot(n,V),0.,1.),2.);
    float back=max(0.,dot(yarnN,normalize(vec3(.8,.5,-.42))));
    float occlusion=visibility();
    vec3 toCore=(coreEye-eyePos)/uScale;
    float falloff=1./(1.+1.8*dot(toCore.xy,toCore.xy));
    float facing=dot(yarnN,normalize(toCore));
    float warm=clamp(light*falloff*(1.15+.72*facing),0.,1.);
    float abrasion=exp(-d*.17)*(.5+2.7*h);
    float rolloff=exp(-abs(d-1.6)*1.3);
    float crease=exp(-abs(d-3.6)*.94);
    vec3 base=mix(vec3(.075,.134,.245),raw,clamp(weave*1.38,0.,1.));
    base=pow(max(base,vec3(.001)),vec3(1.85))*vec3(.87,.86,.94);
    base+=vec3(.029,.049,.075)*abrasion*roll*(1.+rolloff);
    vec3 fill=vec3(.24,.23,.33)+light*vec3(.3,.18,.23);
    vec3 c=base*(fill+top*vec3(1.48,1.66,1.96)*key*key*occlusion);
    c+=shine*vec3(.26,.36,.57)*(fibre+.64*pow(key,7.))*(.24+2.35*h)*occlusion;
    c*=1.-roll*.79*crease;
    vec3 bounce=mix(vec3(.23,.28,.52),vec3(1.,.39,.22),warm);
    c+=rim*bounce*(.16*back+.31*rolloff+.13*abrasion)*(.28+4.*h);
    float transmission=exp(-d*.18)*(.42+2.6*h);
    c+=light*falloff*vec3(1.,.32,.19)*(.32*transmission+.21*pow(max(0.,facing),2.));
    c+=vec3(.086,.024,.062)*light*fibre*(.3+h);
    c*=gain*(.54+.52*light)*smoothstep(-.16,.19,u)*mix(.57,1.,occlusion);
    // long running cotton stitches, each end sinking into a dark needle hole
    float along=v<.5?fabric.x:fabric.y;
    float pitch=min(6.6,w*.113);
    for(int i=0;i<3;i++){
      float row=float(i);
      float period=7.6*stitchLen+3.1;
      float run=along+row*period*.44+.38*sin(along*.18+row);
      float drift=.35*sin(along*.16+row*1.3);
      float seed=hash(vec2(floor(run/period),row))-.5;
      float x=mod(run,period)-period*.5;
      float y=d-(row+1.)*pitch-(.073+.09*seed)*x-.58*seed+drift;
      float halfLen=3.8*stitchLen-.78+.63*seed;
      float end=abs(x)-halfLen;
      float dist=length(vec2(max(end,0.),y));
      float fade=smoothstep(4.+row*5.,12.+row*6.,w)*thread;
      float stitch=1.-smoothstep(.84-aa,.84+aa,dist);
      float dent=length(vec2(max(0.,end),y-.7));
      float press=exp(-.30*dent*dent);
      float hole=exp(-1.3*((end-.47)*(end-.47)+y*y));
      float bevel=exp(-3.5*(y+.22)*(y+.22));
      float twist=.87+.13*sin(5.2*x+3.*y)+.14*(hash(floor(vec2(x,y)*5.))-.5);
      vec3 floss=mix(vec3(1.,.25,.04),mix(vec3(.82,.83,.88),vec3(1.,.66,.44),warm),white);
      c*=1.-min(.95,fade*(.91*hole+.74*press));
      c+=floss*stitch*fade*twist*(.58+.67*bevel)*(.083+key*.57*occlusion+warm*.54)
        *(1.-.13*row+.24*seed)*(1.-.7*hole)*smoothstep(-.06,.12,u)*(.64+.55*light);
    }
    // the inside of the shell receives only spill from the core
    c*=mix(1.,.16,smoothstep(.02,.72,(-eyePos.z+coreEye.z)/uScale));
    c*=.55+.45*smoothstep(.1,.51,light);
    c+=vec3(.64,.19,.14)*warm*exp(-d*.15)*(.23+.65*rolloff);
    gl_FragColor=vec4(c*uPower,0.);
  }`;

// The hem mask (the stage's hem rays): the bound rims, in stretches Amount lets through, only in front of the core and
// not behind other cloth
const HEM_VERT = `
  varying float vSeed, vDepth; varying vec4 vClip;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    vSeed = dot(position, vec3(12.9, 7.8, 9.1)); vDepth = -mv.z;
    gl_Position = vClip = projectionMatrix * mv;
  }`;
const HEM_FRAG = `
  uniform float uPower, uHemAmount, uCoreDepth, uHemLight;
  varying float vSeed, vDepth; varying vec4 vClip;
  ${HIDE_GLSL}
  void main(){
    if (vDepth > uCoreDepth) discard;
    float g = .5 + .5 * sin(vSeed * 3.7 + sin(vSeed * 1.3) * 2.);
    float on = smoothstep(1. - uHemAmount - .08, 1. - uHemAmount + .08, g);
    gl_FragColor = vec4(vec3(1., .38, .07) * 1.1 * uPower * uHemLight * on * (1. - plateHide(vClip, vDepth)), 1.);
  }`;

// an opaque material that leaves alpha at 0 (the stage reads alpha as extra plate bloom)
const noAlpha = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace(/}\s*$/, ' gl_FragColor.a = 0.; }'); }; return m; };
// blending that leaves the target's alpha as it is
const KEEP_ALPHA = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

const ROWS = 112, COLS = 44;

export class Denim {
  /** The denim and the flower, in plate-morph's units: scale it to the stage (setScale). */
  group = new THREE.Group();
  /** Lights for the bound rims (standard materials): add these to the scene. */
  lights = [];
  #clock = 0; #phase = 0;
  #shellLimits = { value: new THREE.Vector2() };
  #unfurl = { value: 0 };

  /**
   * @param G           the globals (see common.js): the hem mask hides behind the cloth through the plate view
   * @param textureUrl  the indigo twill swatch
   */
  constructor(G, textureUrl) {
    this.viewMaterial = plateViewMaterial();
    this.params = { ...P };
    this.base = { uTime: { value: 0 }, uCore: { value: .5 }, uPower: { value: 1 }, uFlower: { value: 1 }, shellLimits: this.#shellLimits };
    this.hemUniforms = { ...G, uPower: this.base.uPower, uHemAmount: { value: 1 }, uCoreDepth: { value: 1 }, uHemLight: { value: 1 } };
    this.hemMaterial = new THREE.ShaderMaterial({ uniforms: this.hemUniforms, vertexShader: HEM_VERT, fragmentShader: HEM_FRAG,
      side: THREE.DoubleSide, ...ADDITIVE, depthTest: false, depthWrite: false, transparent: true });

    // the shadow map: the panels seen from the softbox
    this.keyCamera = new THREE.OrthographicCamera(-1.85, 1.85, 1.85, -1.85, .1, 10);
    this.keyCamera.layers.set(SHADOW_LAYER);
    this.lightVP = new THREE.Matrix4();
    this.depthPass = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    this.shadows = new THREE.WebGLRenderTarget(768, 768);
    this.shadows.depthTexture = new THREE.DepthTexture(768, 768);

    const twill = new THREE.TextureLoader().load(textureUrl);
    twill.wrapS = twill.wrapT = THREE.RepeatWrapping;
    twill.anisotropy = 8;
    this.cloth = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        dye: { value: twill }, lightVP: { value: this.lightVP }, shadowDepth: { value: this.shadows.depthTexture },
        coreEye: { value: new THREE.Vector3(0, 0, -6.2) }, uScale: { value: 1 }, uPower: this.base.uPower,
        ...Object.fromEntries(['light', 'weave', 'rim', 'thread', 'stitchLen', 'white', 'shine', 'top', 'gain', 'roll'].map(k => [k, { value: 1 }])),
      },
      vertexShader: CLOTH_VERT, fragmentShader: CLOTH_FRAG,
    });
    this.liningMat = this.cloth.clone();
    this.liningMat.uniforms = this.cloth.uniforms;
    this.liningMat.fragmentShader = CLOTH_FRAG.replace('gl_FragColor=vec4(c*uPower,0.);', 'gl_FragColor=vec4(c*uPower*.48,0.);');
    this.bindingMat = noAlpha(new THREE.MeshStandardMaterial({ color: 0x182340, roughness: .89, side: THREE.DoubleSide }));
    this.lintMat = new THREE.LineBasicMaterial({ transparent: true, vertexColors: true, depthWrite: false, opacity: .44, ...KEEP_ALPHA });
    this.keyLight = new THREE.DirectionalLight(0xdbe5ff, 2);
    this.lights.push(this.keyLight, this.keyLight.target, new THREE.HemisphereLight(0xb9caff, 0x895453, .64));

    this.#makeSilk();
    this.panels = CUTS.map((cut, i) => this.#makePanel(cut, i));
    this.#makeKnot();
    this.responses = DELAY.map(() => ({ value: { ...DENIM_STATES.idle }, gather: 0, velocity: Object.fromEntries(SHAPE_KEYS.map(k => [k, 0])) }));
  }

  /** A plate-view copy of a mesh (same geometry), as its child: it hides the particles and the core behind it. */
  #view(mesh) {
    const v = new THREE.Mesh(mesh.geometry, this.viewMaterial);
    v.layers.set(LAYER.plateView); v.frustumCulled = false;
    mesh.add(v);
  }

  // ---------------------------------------------------------------- the flower and the backlit lining
  #makeSilk() {
    const silk = this.silk = new THREE.Group();
    this.group.add(silk);
    this.liningGlow = new THREE.Mesh(new THREE.SphereGeometry(1.015, 64, 40), new THREE.ShaderMaterial({
      uniforms: this.base, side: THREE.BackSide, transparent: true, depthWrite: false, ...ADDITIVE,
      vertexShader: LINING_GLOW_VERT, fragmentShader: LINING_GLOW_FRAG,
    }));
    silk.add(this.liningGlow);
    const grid = new THREE.PlaneGeometry(1, 1, 80, 32);
    for (let layer = 0; layer < 4; layer++) {
      const count = [7, 5, 4, 8][layer];
      const mat = new THREE.ShaderMaterial({
        side: THREE.DoubleSide, transparent: true, depthWrite: false, ...ADDITIVE, forceSinglePass: true,
        uniforms: { ...this.base, unfurl: this.#unfurl, layer: { value: layer }, count: { value: count } },
        vertexShader: PETAL_VERT, fragmentShader: PETAL_FRAG,
      });
      const whorl = new THREE.InstancedMesh(grid, mat, count);
      whorl.frustumCulled = false;
      silk.add(whorl);
    }
  }

  // ---------------------------------------------------------------- a panel: the cloth, its lining and rim, lint
  #makeLint(index) {
    const rand = rng(index * 193 + 105);
    const count = 920, points = new Float32Array(count * 6), colours = new Float32Array(count * 6);
    const roots = new Uint16Array(count), offsets = new Float32Array(count * 3);
    for (let k = 0; k < count; k++) {
      const r = Math.floor(rand() * ROWS);
      const edge = rand() < .5 ? 0 : COLS;
      roots[k] = r * (COLS + 1) + (rand() < .85 ? edge : Math.floor(rand() * COLS));
      const length = (.45 + Math.pow(rand(), 3) * 2.8) / 175;
      const a = rand() * Math.PI * 2;
      offsets[k * 3] = length * Math.cos(a); offsets[k * 3 + 1] = length * Math.sin(a); offsets[k * 3 + 2] = length * .45;
      const intensity = (.09 + .38 * rand()) * (1 - r / ROWS * .6);
      colours.set([intensity * .36, intensity * .52, intensity, intensity * .68, intensity * .76, intensity], k * 6);
    }
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', attr);
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    const lines = new THREE.LineSegments(geo, this.lintMat);
    lines.frustumCulled = false;
    return { lines, update(positions, reach) {
      for (let k = 0; k < count; k++) {
        const materialRow = Math.floor(roots[k] / (COLS + 1));
        const row = ROWS - (ROWS - materialRow) / Math.min(1, reach);
        const j = k * 6, o = k * 3;
        if (row < 0) { points.fill(0, j, j + 6); continue; }
        const lo = Math.floor(row), f = row - lo;
        const i = (lo * (COLS + 1) + roots[k] % (COLS + 1)) * 3, next = i + 3 * (COLS + 1);
        for (let axis = 0; axis < 3; axis++) points[j + axis] = positions[i + axis] * (1 - f) + positions[next + axis] * f;
        points[j + 3] = points[j] + offsets[o]; points[j + 4] = points[j + 1] + offsets[o + 1]; points[j + 5] = points[j + 2] + offsets[o + 2];
      }
      attr.needsUpdate = true;
    } };
  }

  #makeBinding(mesh) {
    const lining = new THREE.Mesh(mesh.geometry, this.liningMat);
    lining.frustumCulled = false;
    const border = [];
    for (let r = 0; r <= ROWS; r++) border.push(r * (COLS + 1));
    for (let r = ROWS; r >= 0; r--) border.push(r * (COLS + 1) + COLS);
    const geo = new THREE.BufferGeometry(), indices = [];
    const xyz = new THREE.BufferAttribute(new Float32Array(border.length * 6), 3);
    geo.setAttribute('position', xyz);
    for (let k = 0; k < border.length; k++) { const a = 2 * k, b = (a + 2) % (border.length * 2); indices.push(a, b, a + 1, b, b + 1, a + 1); }
    geo.setIndex(indices);
    const rim = new THREE.Mesh(geo, this.bindingMat);
    rim.frustumCulled = false;
    const hem = new THREE.Mesh(geo, this.hemMaterial);
    hem.layers.set(LAYER.hems); hem.frustumCulled = false;
    mesh.add(lining, rim, hem);
    return (vertices, thickness) => {
      const scale = 1 - thickness * .63;
      lining.visible = rim.visible = hem.visible = thickness > 0;
      lining.scale.setScalar(scale);
      for (let k = 0; k < border.length; k++) {
        const n = border[k] * 3, x = vertices[n], y = vertices[n + 1], z = vertices[n + 2];
        xyz.setXYZ(k * 2, x, y, z); xyz.setXYZ(k * 2 + 1, x * scale, y * scale, z * scale);
      }
      xyz.needsUpdate = true;
      geo.computeVertexNormals();
    };
  }

  // Centre and hems follow the guided motion on damped springs, their offsets spread across the width
  #makeDrapeLag() {
    const last = new Float32Array((ROWS + 1) * 9), velocity = new Float32Array(last.length), offset = new Float32Array(9);
    let ready = false;
    return (vertices, dt, softness) => {
      if (!vertices || softness === 0) { ready = false; return; }
      for (let r = 0; r <= ROWS; r++) {
        const u = r / ROWS, base = r * (COLS + 1) * 3;
        const free = sstep(0, .35, u), hem = free * (1 - sstep(.72, 1, u));
        for (let rail = 0; rail < 3; rail++) {
          const slack = rail === 1 ? 0 : hem * (rail === 0 ? 1 : .82);
          const rate = 21 - 9 * free - 4 * slack + 4 * u * u;
          const decay = Math.exp(-rate * .68 * dt), omega = rate * Math.sqrt(1 - .68 * .68);
          const c = Math.cos(omega * dt), s = Math.sin(omega * dt) / omega;
          for (let axis = 0; axis < 3; axis++) {
            const j = 3 * rail + axis, k = 9 * r + j;
            const target = vertices[base + rail * (COLS / 2) * 3 + axis];
            const delta = ready ? last[k] - target : 0, speed = ready ? velocity[k] : 0;
            const lag = decay * (delta * c + (speed + .68 * rate * delta) * s);
            velocity[k] = decay * (speed * c - (.68 * rate * speed + rate * rate * delta) * s);
            last[k] = target + lag;
            const limit = .053 + .028 * slack;
            offset[j] = softness * free * limit * Math.tanh(lag / limit);
          }
        }
        for (let j = 0; j <= COLS; j++) {
          const t = 2 * j / COLS - 1, left = .5 * t * (t - 1), right = .5 * t * (t + 1);
          for (let a = 0; a < 3; a++) vertices[base + 3 * j + a] += left * offset[a] + (1 - t * t) * offset[a + 3] + right * offset[a + 6];
        }
      }
      ready = true;
    };
  }

  #makePanel([a, b], index) {
    const geometry = new THREE.PlaneGeometry(1, 1, COLS, ROWS);
    const pattern = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
    geometry.setAttribute('pattern', pattern);
    const grain = new THREE.BufferAttribute(new Float32Array(pattern.count * 2), 2);
    geometry.setAttribute('grain', grain);
    geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
    let sa = 0, sb = 0, prev;
    const sections = Array.from({ length: ROWS + 1 }, (_, i) => {
      const u = i / ROWS, A = hemPoint(a, u), B = hemPoint(b, u);
      if (prev) { sa += A.distanceTo(prev.A); sb += B.distanceTo(prev.B); }
      const width = A.distanceTo(B);
      for (let j = 0; j <= COLS; j++) {
        const k = i * (COLS + 1) + j;
        geometry.attributes.uv.setXY(k, u, j / COLS);
        pattern.setXYZ(k, sa, sb, width);
        const x = A.x + (B.x - A.x) * j / COLS, y = A.y + (B.y - A.y) * j / COLS;
        const theta = [.06, -.12, .28, -.08, .14, -.28, .18, -.21][index];
        grain.setXY(k, x * Math.cos(theta) - y * Math.sin(theta) + index * 71, x * Math.sin(theta) + y * Math.cos(theta) + index * 53);
      }
      const [aOpen, bOpen] = WORKING_CUTS[index];
      return prev = { A, B, width, sa, sb, ao: hemPoint(aOpen, u), bo: hemPoint(bOpen, u) };
    });
    const mesh = new THREE.Mesh(geometry, this.cloth);
    mesh.layers.enable(SHADOW_LAYER);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    const binding = this.#makeBinding(mesh);
    const lint = this.#makeLint(index);
    mesh.add(lint.lines);
    this.#view(mesh);
    return { mesh, sections, lint, binding, lag: this.#makeDrapeLag(), kick: 0, kickV: 0, rock: 0, rockV: 0, k: (index * .618) % 1, k2: (index * .382 + .2) % 1 };
  }

  // ---------------------------------------------------------------- the knot: one denim binding over the gathered ends
  #makeKnot() {
    const knotGeo = new THREE.TorusKnotGeometry(.176, .074, 192, 24, 2, 3);
    const pos = knotGeo.attributes.position, uv = knotGeo.attributes.uv;
    const centre = new THREE.Vector3(), prevCentre = new THREE.Vector3(), sample = new THREE.Vector3();
    const grain = new THREE.BufferAttribute(new Float32Array(uv.count * 2), 2), pattern = new THREE.BufferAttribute(new Float32Array(uv.count * 3), 3);
    let length = 0;
    for (let r = 0; r <= 192; r++) {
      centre.set(0, 0, 0);
      for (let j = 0; j < 24; j++) centre.add(sample.fromBufferAttribute(pos, r * 25 + j));
      centre.multiplyScalar(1 / 24);
      if (r) length += centre.distanceTo(prevCentre) * 210;
      prevCentre.copy(centre);
      for (let j = 0; j <= 24; j++) {
        const k = r * 25 + j, v = uv.getY(k);
        const fold = 1 + .09 * Math.cos(4 * Math.PI * v + .35 * Math.sin(r * Math.PI / 16));
        sample.fromBufferAttribute(pos, k).lerp(centre, 1 - fold);
        pos.setXYZ(k, sample.x, sample.y, sample.z * .72);
        grain.setXY(k, length, v * 96);
        pattern.setXYZ(k, length, length, 96);
      }
    }
    knotGeo.computeVertexNormals();
    knotGeo.setAttribute('grain', grain);
    knotGeo.setAttribute('pattern', pattern);
    pos.setUsage(THREE.DynamicDrawUsage);
    this.knotRest = pos.array.slice();
    this.knot = new THREE.Mesh(knotGeo, this.cloth);
    this.knot.position.z = -1.24;
    this.knot.layers.enable(SHADOW_LAYER);
    this.knot.frustumCulled = false;
    this.#view(this.knot);
    this.group.add(this.knot);
    this.tension = { turn: 0, width: 1, lift: 0, x: 0, y: 0 };
  }

  // the same twist and uneven pull on the binding and the cloth under it
  #bindVertex(pos, k, x, y, z, weight) {
    const { turn, width, lift, x: px, y: py } = this.tension;
    const pull = px * x + py * y, scale = 1 + weight * (width - 1 + pull), angle = weight * (turn + .55 * (py * x - px * y));
    const c = Math.cos(angle) * scale, s = Math.sin(angle) * scale;
    pos.setXYZ(k, c * x - s * y, s * x + c * y, z - weight * (lift + .22 * pull));
  }

  #animateKnot(time) {
    const { value, gather } = this.responses[0], T = this.tension;
    const open = sstep(.04, .45, value.open), energy = this.params.growth * value.breath, breath = energy * respiration(time - .4);
    T.turn = .32 * open + .12 * breath - .58 * gather;
    T.width = 1.03 - .12 * open - .47 * gather + .055 * breath;
    T.lift = .027 * open + .09 * gather + .019 * breath;
    T.x = .32 * energy * Math.cos(time * 1.14); T.y = .32 * energy * Math.sin(time * 1.14);
    const g = this.knot.geometry, pos = g.attributes.position, rest = this.knotRest;
    for (let k = 0, j = 0; k < pos.count; k++, j += 3) this.#bindVertex(pos, k, rest[j], rest[j + 1], rest[j + 2], 1);
    pos.needsUpdate = true;
    g.computeVertexNormals();
  }

  // ---------------------------------------------------------------- the drape
  #drape(i, q, time, dt) {
    const panel = this.panels[i], { mesh, sections } = panel, pos = mesh.geometry.attributes.position;
    const [, , start, mid, end, crown, dx, dy] = CUTS[i];
    const open = Math.max(0, (q.open - .08) / .37);
    const energy = q.growth * q.breath;
    const phase = time - .13 * DELAY[i] + .27 * Math.sin(time * .23 + i * 2.7);
    const solo = time * (.73 + .065 * i) + i * 2.4;
    const drift = q.drift * Math.sin(time * .48 + i);
    const split = (q.gap - .12) * 180 + drift * 4;
    const gather = this.responses[i].gather;
    const cycle = .72 * respiration(phase + i * .87) + .28 * Math.sin(solo * .84);
    const excursion = TIED && i < 4 ? (i % 2 === 0 ? .54 : .39) : 1;
    const reach = 1 + .64 * Math.tanh((energy * excursion * (.202 * cycle - .128) - gather) / .64);
    const pose = sstep(0, 1, open);
    const { grain, pattern } = mesh.geometry.attributes;
    const inner = i >= 4;
    const lane = (i % 4) * Math.PI / 2 + (inner ? Math.PI / 4 : 0);
    const arc = (inner ? 2.89 : 3.13) - (inner ? .31 : .21) * pose + .14 * (q.length - 1.15) - split * .002
      + (inner ? .12 * (1 - pose) : -.12 * (i % 2) + .046 * Math.sin(3.8 * i));
    const angle = (q.lean - 20) * .012 + (q.baseAng - 82) * .005 + JIT[i].az * q.variation * .25;
    const pathPoint = this.#pp, clothPoint = this.#cp;
    for (let r = 0; r <= ROWS; r++) {
      // the point stays at material coordinate 1: it travels farther along the guide while fresh cloth emerges at the root
      const u = r / ROWS, track = u * reach;
      const material = reach > 1 ? u : 1 - reach + track;
      guideAt(sections, track * ROWS, pose, pathPoint);
      guideAt(sections, material * ROWS, pose, clothPoint);
      const width = Math.hypot(clothPoint.dx, clothPoint.dy);
      const bend = Math.sin(Math.PI * u);
      const lag = (1 - u) * 5.3;
      const flex = energy * (.75 * Math.sin(phase * 1.36 + lag + i) + .25 * Math.sin(solo + lag * 1.45));
      const lift = energy * respiration(phase + lag * .62);
      const z = start * (1 - u) + end * u - 32 * Math.exp(-u * 16) + (mid - (start + end) * .5) * bend + open * 25 * u + 14 * lift * bend + 19 * flex * u * u;
      const taper = 1 + (.5 - q.tipLen) * u + (1.35 - q.taper) * .28 * u * u;
      const gatherWidth = 1 - .30 * (1 - sstep(0, .23, u)) * sstep(0, .32, 1 - reach);
      const give = q.softness * bend * (energy + .6 * gather) * Math.min(1, width / 46);
      const ripple = material * 10.4 + phase * 2.35 + i * 1.83;
      const looseLeft = give * Math.sin(ripple), looseRight = give * Math.sin(ripple + 2.25 + .5 * Math.sin(solo));
      const cap = Math.min(1, u / .145), roundEnd = Math.sin(cap * Math.PI * .5);
      const span = roundEnd * gatherWidth * (1 + lift * .105 * bend) * (1 + .09 * bend * (1 - pose)) * q.width / .42 * Math.max(.1, taper)
        * (1 + Math.max(0, .08 - q.open) * 2) * (1 - open * .09) * (1 + q.variation * .2 * JIT[i].wid);
      const travel = Math.min(3.135, arc * track);
      const release = sstep(.14, .62, travel);
      const cutSpread = (inner ? 1.03 : 1.13) * Math.tanh(width * span / 49);
      const cover = 1 + (.22 * (1 - pose) + .08) * sstep(.33, .72, u);
      const spread = .86 + (cutSpread * cover - .86) * release;
      const hemWidth = 230 * Math.sin(travel) * spread;
      for (let j = 0; j <= COLS; j++) {
        const v = j / COLS, t = v - .5;
        const seam = Math.min(v, 1 - v) * hemWidth;
        const flutter = looseLeft * (1 - v) * (1 - v) + looseRight * v * v;
        const idx = r * (COLS + 1) + j;
        const along = material * arc * 235;
        grain.setXY(idx, along + i * 77, t * hemWidth + i * 37);
        pattern.setXYZ(idx, along, along, hemWidth);
        const tuck = Math.sin(u * 19 + i * 2 + v * 5 - flex * 1.9) * Math.sin(Math.PI * v) * bend;
        const pucker = (.49 * Math.sin(material * 115 + i + v * 8) + .26 * Math.sin(material * 67 + v * 15)) * Math.exp(-seam * .11);
        const rise = pucker + tuck * 3.55 + crown * (1 - 4 * t * t) * (.44 + q.cup * 1.75 + .25 * lift) + width * t * (q.twist - .05 + open * .18 + .2 * flex * u)
          + q.hem * 2.6 * Math.exp(-Math.abs(seam - 1.6) * .72) - q.thick * 145 * Math.exp(-seam * 1.12);
        const relief = rise * roundEnd * Math.min(1, width / 42) + flutter * 9 + give * 3.6 * Math.sin(ripple + v * 4.2);
        const a = lane + panel.rock * .35 * u + travel * (.53 + .22 * (q.curl - 1.7)) + t * spread + .12 + (inner ? 0 : .48 * sstep(.43, 1, u) - .26 * pose)
          + release * (angle + .12 * Math.sin(6.28 * u + i) + .09 * flex + .25 * q.tipCurl * u * u);
        const pleat = (1 - release) * sstep(.035, .18, travel) * (.022 * Math.cos(t * 10 + i * .7 + travel * 4) + (inner ? -.021 : .021));
        const depthOffset = .07 * Math.tanh((.004 * relief + .00065 * z) / .07);
        const radius = 1.18 + panel.kick * u + pleat + release * ((inner ? -.104 : .063) + depthOffset + .13 * open * u * u + .035 * lift * bend);
        const polar = travel - .29 * t * spread * Math.sin(travel);
        const ring = radius * Math.sin(polar);
        const px = ring * Math.cos(a), py = ring * Math.sin(a), pz = -radius * Math.cos(polar);
        if (travel < .62) this.#bindVertex(pos, idx, px, py, pz, 1 - sstep(.27, .62, travel));
        else pos.setXYZ(idx, px, py, pz);
      }
    }
    this.panels[i].lag(pos.array, dt, q.softness);
    this.panels[i].binding(pos.array, q.thick);
    this.panels[i].lint.update(pos.array, reach);
    grain.needsUpdate = pattern.needsUpdate = true;
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }
  #pp = {}; #cp = {};

  // each panel keeps its shape and its velocity, so a new target partway through a move doesn't snap it back
  #follow(i, dt, target) {
    const { value, velocity } = this.responses[i];
    const rate = 5.1 / (1 + .085 * DELAY[i]), decay = Math.exp(-rate * dt);
    for (const key of SHAPE_KEYS) {
      const delta = value[key] - target[key];
      const step = (velocity[key] + rate * delta) * dt;
      value[key] = target[key] + (delta + step) * decay;
      velocity[key] = (velocity[key] - rate * step) * decay;
    }
    const pull = .29 * (1 - Math.exp(-9 * velocity.open * velocity.open));
    this.responses[i].gather += (pull - this.responses[i].gather) * (1 - Math.exp(-dt * 5.2));
    return value;
  }

  #updateShellLimits() {
    let [inner, outer] = clothBounds(this.knot.geometry, this.knot.position.z);
    for (const { mesh } of this.panels) {
      const [low, high] = clothBounds(mesh.geometry);
      inner = Math.min(inner, low * mesh.children[0].scale.x);
      outer = Math.max(outer, high);
    }
    this.#shellLimits.value.set(Math.max(.001, inner - .028), outer + .024);
    this.liningGlow.scale.setScalar(Math.min(1, this.#shellLimits.value.x / 1.015));
  }

  /** Jump to a preset's shape at once, no morph (preset: a state's values, brain/settings.js). */
  snap(preset) {
    const to = Object.fromEntries(Object.entries(SHAPE_MAP).map(([k, key]) => [k, preset[key] ?? DENIM_STATES.idle[k]]));
    for (const r of this.responses) { r.gather = 0; Object.assign(r.value, to); for (const k of SHAPE_KEYS) r.velocity[k] = 0; }
  }

  /**
   * Advance and pose everything, from the frame's Denim values (brain/schema.js).
   * @param F      the frame (see brain.js)
   * @param waves  the air's shockwaves this frame ({ r, a }, see air.js): each panel is kicked as one passes it
   * @param radius where the cloth is, in orb units (for the shockwaves)
   */
  update(F, waves = [], radius = 1) {
    const { v, b, mod } = F, dt = F.dt, Q = this.params;
    for (const [k, key] of Object.entries(STATE_MAP)) if (v[key] !== undefined) Q[k] = v[key];
    for (const [k, key] of Object.entries(BUILD_MAP)) if (b[key] !== undefined) Q[k] = +b[key];
    const target = {};
    for (const [k, key] of Object.entries(SHAPE_MAP)) target[k] = v[key] ?? DENIM_STATES.idle[k];
    target.open = Math.max(0, target.open * (mod.openBoost ?? 1) + (mod.openPush ?? 0));   // the drivers part and open it
    this.#clock += dt;
    this.#phase += dt * Q.tempo * F.tempo * (.68 + .59 * this.responses[0].value.core) * (1 + .075 * Math.sin(this.#clock * .39));
    // shockwaves: each panel bounces out and rocks on its own springs as the ring passes the cloth
    const wobble = v.wobble ?? 1;
    for (const p of this.panels) {
      for (const w of waves) {
        const near = Math.exp(-(((w.r - radius) / .25) ** 2));
        if (near > .02) { p.kickV += w.a * near * dt * 3.5 * wobble * (.7 + .6 * p.k); p.rockV += w.a * near * dt * 7 * wobble * (p.k2 - .5); }
      }
      p.kickV += (-30 * p.kick - 3.2 * p.kickV) * dt; p.kick += p.kickV * dt;
      p.rockV += (-26 * p.rock - 2.6 * p.rockV) * dt; p.rock += p.rockV * dt;
      p.kick = Math.max(-.05, Math.min(.25, p.kick)); p.rock = Math.max(-.4, Math.min(.4, p.rock));
    }
    const q = {};
    this.panels.forEach((_, i) => {
      const shape = this.#follow(i, dt, target);
      if (i === 0) this.#animateKnot(this.#phase);
      Object.assign(q, Q, shape);
      this.#drape(i, q, this.#phase, dt);
    });
    this.#updateShellLimits();
    const core = this.responses[0].value.core, power = Math.min(1.2, v.power / 1.6);   // tuned at Idle's brightness
    this.base.uCore.value = core;
    this.base.uPower.value = power;
    this.base.uFlower.value = v.flowerBright ?? 1;
    this.#unfurl.value = sstep(0, .45, this.responses[0].value.open);
    this.#spin += dt * .065 * (v.flowerSpin ?? 1) * Q.tempo * F.tempo * (.68 + .59 * core);
    this.silk.rotation.z = this.#spin;
    this.silk.visible = (v.flowerBright ?? 1) > 0;
    this.base.uTime.value = (this.#phase + .27) / 1.3;
    this.lintMat.opacity = Q.twill * (.42 + .5 * core) * Math.min(1, power);
    const U = this.cloth.uniforms;
    U.light.value = core; U.white.value = Q.white;
    U.weave.value = Q.twill; U.roll.value = Q.hem;
    U.shine.value = Q.sheen; U.rim.value = Q.rim;
    U.top.value = Q.top; U.thread.value = Q.stitch; U.stitchLen.value = Q.stitchLen; U.gain.value = Q.gain / .22;
    this.hemUniforms.uHemAmount.value = v.hemAmount ?? 1;
    this.hemUniforms.uHemLight.value = Math.min(1.5, .4 + core);
  }
  #spin = 0;

  /**
   * Before the frame is drawn: the shadow map from the softbox, and where the core is for the cloth's light.
   * @param renderer, scene, camera  the stage's
   * @param core   the world position of the core
   * @param scale  the denim's world scale
   */
  prepare(renderer, scene, camera, core, scale) {
    const k = this.keyCamera, s = scale;
    k.left = k.bottom = -1.85 * s; k.right = k.top = 1.85 * s; k.near = .1 * s; k.far = 10 * s;
    k.position.set(-2.8 * s + core.x, 3.8 * s + core.y, 4.6 * s + core.z);
    k.lookAt(core);
    k.updateProjectionMatrix(); k.updateMatrixWorld();
    this.lightVP.multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse);
    this.keyLight.position.copy(k.position); this.keyLight.target.position.copy(core);
    this.cloth.uniforms.coreEye.value.copy(core).applyMatrix4(camera.matrixWorldInverse);
    this.cloth.uniforms.uScale.value = s;
    this.hemUniforms.uCoreDepth.value = -this.cloth.uniforms.coreEye.value.z;
    const target = renderer.getRenderTarget(), bg = scene.background;
    scene.overrideMaterial = this.depthPass; scene.background = null;
    renderer.setRenderTarget(this.shadows); renderer.clear();
    renderer.render(scene, k);
    renderer.setRenderTarget(target);
    scene.overrideMaterial = null; scene.background = bg;
  }
}

// Sample a guide at a fractional row; short extrapolations use the end tangent
function guideAt(sections, row, pose, out) {
  const k = Math.max(0, Math.min(ROWS - 1, Math.floor(row)));
  const a = sections[k], b = sections[k + 1], t = row - k;
  const ax = a.A.x + (a.ao.x - a.A.x) * pose, ay = a.A.y + (a.ao.y - a.A.y) * pose;
  const bx = a.B.x + (a.bo.x - a.B.x) * pose, by = a.B.y + (a.bo.y - a.B.y) * pose;
  const dax = b.A.x + (b.ao.x - b.A.x) * pose - ax, day = b.A.y + (b.ao.y - b.A.y) * pose - ay;
  const dbx = b.B.x + (b.bo.x - b.B.x) * pose - bx, dby = b.B.y + (b.bo.y - b.B.y) * pose - by;
  out.x = (ax + bx + (dax + dbx) * t) * .5; out.y = (ay + by + (day + dby) * t) * .5;
  out.dx = bx - ax + (dbx - dax) * t; out.dy = by - ay + (dby - day) * t;
  out.sa = a.sa + (b.sa - a.sa) * t; out.sb = a.sb + (b.sb - a.sb) * t;
  out.k = k; out.t = t;
}

// The inner and outer radius the triangles reach (interiors included)
function clothBounds(geometry, zOffset = 0) {
  const xyz = geometry.attributes.position.array, index = geometry.index.array;
  let low = Infinity, high = 0, edge2 = 0;
  for (let k = 0; k < xyz.length; k += 3) {
    const x = xyz[k], y = xyz[k + 1], z = xyz[k + 2] + zOffset, r2 = x * x + y * y + z * z;
    low = Math.min(low, r2); high = Math.max(high, r2);
  }
  for (let k = 0; k < index.length; k += 3) {
    const a = 3 * index[k], b = 3 * index[k + 1], c = 3 * index[k + 2];
    edge2 = Math.max(edge2, e2(xyz, a, b), e2(xyz, b, c), e2(xyz, c, a));
  }
  return [Math.sqrt(Math.max(0, low - edge2 / 3)), Math.sqrt(high)];
}
const e2 = (xyz, a, b) => (xyz[a] - xyz[b]) ** 2 + (xyz[a + 1] - xyz[b + 1]) ** 2 + (xyz[a + 2] - xyz[b + 2]) ** 2;
