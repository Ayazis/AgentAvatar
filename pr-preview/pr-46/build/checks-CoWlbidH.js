import{C as e,S as t,_ as n,a as r,b as i,f as a,g as o,h as s,i as c,l,n as u,r as d,t as f,v as p,w as m,x as h,y as g}from"./Rosie-CKFHGNdF.js";var _=.022,v=Math.SQRT2,y=`
  #define MAX_PLATES 40
  uniform sampler2D uPlates;
  uniform int uPlateCount, uShape;
  uniform float uGap;
  mat4 plateIn(int i){ return mat4(texelFetch(uPlates, ivec2(0, i), 0), texelFetch(uPlates, ivec2(1, i), 0),
                                   texelFetch(uPlates, ivec2(2, i), 0), texelFetch(uPlates, ivec2(3, i), 0)); }
  vec3 plateC(int i){ return texelFetch(uPlates, ivec2(4, i), 0).xyz; }
  vec4 plateShape(int i){ return texelFetch(uPlates, ivec2(5, i), 0); }
  float shapeDist(int shape, vec2 p){
    if (shape == 1) return length(p);
    if (shape == 7) return length(p * vec2(1., 2.1));
    float k = shape == 2 ? 3. : shape == 5 ? 5. : shape == 6 ? 6. : 4., seg = 6.28318 / k;
    float a = atan(p.y, p.x) + (shape == 4 ? .785398 : 0.) + seg * .5;
    return length(p) * cos(a - floor(a / seg) * seg - seg * .5) / cos(3.14159 / k);
  }
  float plateMargin(vec3 n, int i){
    vec3 c = plateC(i); float dc = dot(n, c), s = 0.;
    for (int j = 0; j < MAX_PLATES; j++) {
      if (j >= uPlateCount) break;
      if (j != i) s += exp(${v.toFixed(5)} * (dot(n, plateC(j)) - dc) / (length(plateC(j) - c) * ${_.toFixed(4)}));
    }
    float m = -${_.toFixed(4)} * log(max(s, 1e-30));
    if (uShape > 0) {
      if (dc < .05) return -1.;
      vec3 U = plateShape(i).xyz, W = cross(c, U);
      float R = plateShape(i).w;
      m = min(m, ${v.toFixed(5)} * R * (1. - shapeDist(uShape, vec2(dot(n, U), dot(n, W)) / (dc * R))));
    }
    return m - uGap;
  }`,b=1.045,x=.925,S=-.004,C=.03,w=.45,T=e=>e.toFixed(4);new n,new n,new n,new n;var ee=`
  uniform float uSolid, uPlateDt, uPlateDrag, uPlateSuck, uPlateVortex;
  ${y}
  vec3 keepSide(vec3 p, vec3 ref){
    if (uSolid < .5) return p;
    for (int i = 0; i < MAX_PLATES; i++) {
      if (i >= uPlateCount) break;
      mat4 M = plateIn(i);
      vec3 q = (M * vec4(p, 1.)).xyz;
      bool outside = length((M * vec4(ref, 1.)).xyz) >= 1.;
      float r = length(q), surf = outside ? ${T(b)} : ${T(x)};
      if (outside ? r >= surf : r <= surf) continue;
      vec3 n = q / max(r, 1e-5);
      if (dot(n, plateC(i)) < ${T(w)}) continue;
      float cov = smoothstep(${T(S)}, ${T(C)}, plateMargin(n, i));
      if (cov <= 0.) continue;
      p = transpose(mat3(M)) * (n * mix(r, surf, cov) - M[3].xyz) / dot(M[0].xyz, M[0].xyz);   // back out (M is a turn and an even scale)
    }
    return p;
  }
  vec3 constrainStep(vec3 p0, vec3 p1, float slide, vec3 lean, out float held, out float outsideHit){
    held = 0.; outsideHit = 0.;
    if (uSolid < .5) return p1;
    for (int i = 0; i < MAX_PLATES; i++) {
      if (i >= uPlateCount) break;
      mat4 M = plateIn(i);
      vec3 c = plateC(i);
      vec3 q0 = (M * vec4(p0, 1.)).xyz, q = (M * vec4(p1, 1.)).xyz;
      // quick skip: both ends far from the plate's patch
      if (dot(normalize(q), c) < .2 && dot(normalize(q0 + 1e-6), c) < .2) continue;
      float r0 = length(q0), r1 = length(q);
      bool outside = r0 >= 1.;
      float surf = outside ? ${T(b)} : ${T(x)};
      if (outside ? r1 >= surf : r1 <= surf) continue;
      vec3 u = q / max(r1, 1e-5);
      if (dot(u, c) < ${T(w)}) continue;
      float cov = smoothstep(${T(S)}, ${T(C)}, plateMargin(u, i));
      if (cov <= 0.) continue;
      float r = mix(r1, surf, cov);
      vec3 g;
      if (uShape > 0) g = u - c;
      else {
        vec3 acc = vec3(0.); float s = 0.;
        for (int j = 0; j < MAX_PLATES; j++) {
          if (j >= uPlateCount) break;
          if (j == i) continue;
          vec3 cj = plateC(j); float w = exp((dot(u, cj) - 1.) / .022);
          s += w; acc += w * cj;
        }
        g = s > 0. ? acc / s - c : u - c;
      }
      vec3 tg = g + lean * .35;
      tg -= u * dot(tg, u);
      float tl = length(tg);
      if (tl > 1e-6) u = normalize(u + tg * (slide * cov / tl));
      p1 = transpose(mat3(M)) * (u * r - M[3].xyz) / dot(M[0].xyz, M[0].xyz);
      if (cov > .05) { held = 1.; outsideHit = outside ? 1. : 0.; }
    }
    return p1;
  }
  // the air the plates drag along. Right beside a plate (a layer on either face) the air moves as that bit of the
  // plate moves (turning, opening, tilting, wobbling); past its edges the air slips round the leading edge (over or
  // under the plate, not shoved ahead of it) and follows strongly behind it, where the plate leaves room that the air rushes into (the backdraft, churning: stir). In the
  // gaps far from any edge, and away from the plates, it is still. Times Shell drags the air.
  mat4 platePrev(int i){ return mat4(texelFetch(uPlates, ivec2(6, i), 0), texelFetch(uPlates, ivec2(7, i), 0),
                                     texelFetch(uPlates, ivec2(8, i), 0), texelFetch(uPlates, ivec2(9, i), 0)); }
  vec3 plateWind(vec3 p, out float stir){
    vec3 w = vec3(0.); stir = 0.;
    if (uPlateDrag <= 0.) return w;
    for (int i = 0; i < MAX_PLATES; i++) {
      if (i >= uPlateCount) break;
      mat4 M = plateIn(i);
      vec3 q = (M * vec4(p, 1.)).xyz, c = plateC(i);
      float r = length(q); vec3 n = q / max(r, 1e-5);
      if (dot(n, c) < .3) continue;
      float k = length(M[0].xyz), dist = (r - 1.) / k;                  // from the plate's face, in orb units
      float fall = exp(-dist * dist / .05);
      if (fall < .01) continue;
      float m = plateMargin(n, i), cov = smoothstep(-.1, .02, m), edge = smoothstep(-.4, -.02, m) * (1. - cov);
      if (cov <= 0. && edge <= 0.) continue;
      vec3 now = transpose(mat3(M)) * (n - M[3].xyz) / (k * k), before = (platePrev(i) * vec4(n, 1.)).xyz;
      vec3 vel = (now - before) / uPlateDt;
      float sp = length(vel);
      if (sp > 8. || sp < 1e-5) continue;                                // a jump (a rebuild), or still
      vec3 out_ = now - transpose(mat3(M)) * (c - M[3].xyz) / (k * k);    // from the plate's centre out to here
      float lead = dot(normalize(out_ + 1e-6), vel / sp), behind = max(0., -lead);
      float f = (cov + edge * 1.1 * behind) * fall;
      // its angle: the part of its motion along its own face only drags the air lightly; the part across it (face
      // first, like a paddle, or a fan blade set at an angle) pushes the air ahead hard and draws it in behind
      vec3 N = normalize(transpose(mat3(M)) * n);
      float vn = dot(vel, N), ahead = smoothstep(-.02, .02, dist * sign(vn));
      vec3 moved = (vel - N * vn) * .8 + N * vn * (1.1 + .9 * ahead);
      // Bernoulli: the fast air beside the plate is at low pressure, so the air round it is drawn in towards the face,
      // as the square of the plate's speed
      vec3 face = N * (dist > 0. ? -1. : 1.);
      // ahead of its leading edge the air is not shoved forward: it slips round the edge, over or under the plate
      vec3 over = N * (smoothstep(-.03, .03, dist) * 2. - 1.) * sp * 1.2 * edge * max(0., lead) * fall;
      // a tip vortex: a plate moving at an angle has more pressure on the face it pushes with, so past its edges the
      // air spills round from that face to the other and rolls up into a spiral that trails behind the edge (what an
      // airplane's wingtip leaves); as strong as the part of its motion across its face, none for a plate sliding flat
      vec3 A = vel / sp, Op = out_ - A * dot(out_, A) - N * dot(out_, N);
      Op /= max(length(Op), 1e-5);
      float sN = clamp(vn * 20., -1., 1.), relO = max(-m, 0.) * .6 + .02, relN = dist;
      vec3 vortex = (N * (-sN * relO) + Op * (sN * relN)) * abs(vn) * uPlateVortex * .3 / (relO * relO + relN * relN + .004)
                  * edge * (.6 + .4 * behind) * fall;
      w += mix(moved, vel, 1. - cov) * f + over + vortex + face * (sp * sp * uPlateSuck * .25 * (cov + edge) * fall * smoothstep(0., .04, abs(dist)));
      stir = max(stir, sp * fall * (cov * .5 + edge * behind * 1.8) + length(vortex));
    }
    return w * uPlateDrag;
  }`,E=document.getElementById(`results`),D=[],O=(e,t,n=``)=>{D.push({name:e,ok:t,detail:n});let r=document.createElement(`li`);r.className=t?`ok`:`fail`,r.textContent=`${t?`✓`:`✗`} ${e}${n?` — ${n}`:``}`,E.append(r)},k=()=>{let e={};return{getItem:t=>e[t]??null,setItem:(t,n)=>{e[t]=n}}},A=document.getElementById(`c`),j=new r(k());j.set(`quality`,1);var M=[],N=await f.create(A,{settings:j,autostart:!1,random:d(7)}),P=N.renderer;P.debug.onShaderError=(e,t,n,r)=>M.push([e.getProgramInfoLog(t),e.getShaderInfoLog(n),e.getShaderInfoLog(r)].filter(Boolean).join(`
`).slice(0,400));for(let e of[1,0])N.stage.rays.model=e,N.frame(1/30);j.set(`quality`,1),P.compile(N.stage.scene,N.stage.camera);for(let e of P.info.programs||[])e.diagnostics&&!e.diagnostics.runnable&&M.push([e.diagnostics.programLog,e.diagnostics.vertexShader?.log,e.diagnostics.fragmentShader?.log].filter(Boolean).join(`
`).slice(0,400));O(`every shader compiles and links`,M.length===0,M.join(` | `));async function F(n,r,a,c){let l=c.length,u=new s(new Float32Array(l*4),l,1,h,o);c.forEach((e,t)=>u.image.data.set([e[0],e[1],e[2],1],t*4)),u.needsUpdate=!0;let d=new m(l,1,{type:o,depthBuffer:!1}),f=new e({uniforms:{...a,tIn:{value:u}},vertexShader:`void main(){ gl_Position = vec4(position.xy, 0., 1.); }`,fragmentShader:`uniform sampler2D tIn; ${n} void main(){ vec3 p = texelFetch(tIn, ivec2(gl_FragCoord.xy), 0).xyz; ${r} }`}),_=new t;_.add(new p(new i(2,2),f)),P.setRenderTarget(d),P.render(_,new g),P.setRenderTarget(null);let v=new Float32Array(l*4);return P.readRenderTargetPixels(d,0,0,l,1,v),d.dispose(),f.dispose(),u.dispose(),v}var I=d(3),L=Array.from({length:64},()=>[I()*4-2,I()*4-2,I()*4-2]);N.air.shock(1),N.air.waves[0].r=1,j.set(`flowTurb`,1);for(let e=0;e<3;e++)N.frame(1/30);var R=await F(c,`gl_FragColor = vec4(airFlow(p) + airShock(p), 1.);`,N.air.uniforms,L),z=0;L.forEach((e,t)=>{N.air.vel(...e);let n=N.air;z=Math.max(z,Math.hypot(n.vx+n.sx-R[t*4],n.vy+n.sy-R[t*4+1],n.vz+n.sz-R[t*4+2]))}),O(`the air is the same in JavaScript and on the GPU`,z<.001,`largest difference ${z.toExponential(1)}`);var B=N.shell,V=L.map((e,t)=>{let n=B.layout.centres[t%Math.min(4,B.count)],r=[n.x+e[0]*.25,n.y+e[1]*.25,n.z+e[2]*.25],i=Math.hypot(...r);return r.map(e=>e/i)}),H=await F(y,`vec4 m; for (int i = 0; i < 4; i++) m[i] = i < uPlateCount ? plateMargin(normalize(p), i) : 0.; gl_FragColor = m;`,B.uniforms,V);z=0,V.forEach((e,t)=>{for(let n=0;n<Math.min(4,B.count);n++){let r=B.layout.margin(...e,n,B.gap);r>-.3&&(z=Math.max(z,Math.abs(r-H[t*4+n])))}}),O(`the plates are the same in JavaScript and on the GPU`,z<.002,`largest difference ${z.toExponential(1)}`),j.set(`shellDrag`,2),j.set(`spin`,1),j.set(`open`,.8);for(let e=0;e<5;e++)N.frame(1/30);var U=L.map((e,t)=>{let n=B.plates[t%B.count],r=n.toOrb,i=n.c,a=1+(t%5-2)*.04,o=t%2?.45:.1,s=[i.x+e[0]*o,i.y+e[1]*o,i.z+e[2]*o],c=Math.hypot(...s),[l,u,d]=s.map(e=>e/c*a);return[r[0]*l+r[4]*u+r[8]*d+r[12],r[1]*l+r[5]*u+r[9]*d+r[13],r[2]*l+r[6]*u+r[10]*d+r[14]]}),W=await F(ee,`float st; gl_FragColor = vec4(plateWind(p, st), 1.);`,B.uniforms,U);z=0;var G=0;U.forEach((e,t)=>{B.plateWind(...e),G=Math.max(G,Math.hypot(B.wx,B.wy,B.wz)),z=Math.max(z,Math.hypot(B.wx-W[t*4],B.wy-W[t*4+1],B.wz-W[t*4+2]))}),O(`the plates drag the air the same in JavaScript and on the GPU`,z<.001&&G>.05,`largest difference ${z.toExponential(1)}, fastest ${G.toFixed(2)}`),j.resetAll(),j.set(`quality`,1);var K=[[`swirls`,0,u.ribbonRows],[`dust`,u.dust,u.spark-u.dust],[`sparks`,u.spark,u.end-u.spark]],q=[];for(let e of[`max`,`min`]){for(let t of a)j.set(t,l[t][e]);j.set(`power`,1),j.set(`ribCount`,3),N.burst(),N.tap();for(let e=0;e<40;e++)N.frame(1/30);for(let[t,n,r]of K)for(let i of[0,1,2,3])N.sim.read(n,r,i).some(e=>!Number.isFinite(e))&&q.push(`${t} at ${e} (texture ${i})`)}O(`no particle ends up NaN or infinite at the sliders’ extremes`,q.length===0,q.join(`, `)),j.resetAll(),j.set(`quality`,1),j.set(`flareEvery`,0);async function J(e){let t=new r(k());t.set(`quality`,1),t.set(`flareEvery`,0),t.set(`ribCount`,3),t.set(`dustAmount`,1500);let n=await f.create(document.createElement(`canvas`),{settings:t,autostart:!1,random:d(11)});n.stage.renderer.setSize(320,214,!1);for(let e=0;e<60;e++)n.frame(1/30);e&&n.burst();for(let e=0;e<12;e++)n.frame(1/30);let i=Object.fromEntries(K.map(([e,t,r])=>[e,n.sim.read(t,Math.min(r,4),0)])),a=n.shell.plates.map(e=>[...e.toOrb]),o=n.wisps.streams.map(e=>[e.ax,e.ay,e.az]);return n.destroy(),{kinds:i,plates:a,wisps:o}}var Y=await J(!1),X=await J(!0),te=(e,t)=>{let n=0,r=0;for(let i=0;i<e.length;i+=4)(e[i+3]!==0||e[i]!==0)&&(n+=Math.hypot(e[i]-t[i],e[i+1]-t[i+1],e[i+2]-t[i+2]),r++);return r?n/r:0};for(let[e]of K){let t=te(Y.kinds[e],X.kinds[e]);O(`a burst moves the ${e}`,t>.001,`on average ${t.toFixed(3)}`)}var Z=Y.plates.reduce((e,t,n)=>e+Math.hypot(t[12]-X.plates[n][12],t[13]-X.plates[n][13],t[14]-X.plates[n][14]),0)/Y.plates.length;O(`a burst moves the plates`,Z>.001,`on average ${Z.toFixed(3)}`);var Q=Y.wisps.reduce((e,t,n)=>e+(t[0]===void 0?0:Math.hypot(t[0]-X.wisps[n][0],t[1]-X.wisps[n][1],t[2]-X.wisps[n][2])),0);O(`a burst moves the wisps`,Q>.001,`in all ${Q.toFixed(3)}`),j.resetAll(),j.set(`quality`,1);for(let e=0;e<30;e++)N.frame(1/60);var ne=performance.now();for(let e=0;e<60;e++)N.frame(1/60);P.getContext().finish?.();var $=(performance.now()-ne)/60;O(`a frame (CPU side, defaults, High) takes under 8 ms`,$<8,`${$.toFixed(2)} ms`),document.body.dataset.done=D.every(e=>e.ok)?`pass`:`fail`,window.checkResults=D;