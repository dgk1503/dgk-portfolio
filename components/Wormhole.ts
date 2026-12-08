import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { projects } from './projects';
import { STATIONS, END_ARC, clamp, smooth } from './journey';

export type FrameState = { p: number; arc: number; vel: number; time: number; dt: number; intro: number };
export type WormholeOptions = {
  onHover: (index: number) => void;
  onSelect: (index: number) => void;
  reduce: boolean;
  forceHigh: boolean;
};

const TUBE_R = 14;
const SCREEN_W = 11;
const SCREEN_ASPECT = 2940 / 1912;
const SCREEN_H = SCREEN_W / SCREEN_ASPECT;
const COLS = 14;
const ROWS = 9;

const NOISE_GLSL = /* glsl */ `
float hash(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){
  vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }
`;

export function createWormhole(container: HTMLElement, opts: WormholeOptions) {
  const reduce = opts.reduce;
  const coarse = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 800;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);

  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x020204);
  renderer.toneMapping = THREE.NoToneMapping;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 420);
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(o: T) => (disposables.push(o), o);

  /* ------------------------------------------------------------------ path */
  const points: THREE.Vector3[] = [];
  for (let k = 0; k <= 12; k++) {
    const ease = Math.min(1, k / 1.6);
    points.push(new THREE.Vector3(Math.sin(k * 0.85) * 18 * ease, Math.sin(k * 1.1 + 0.4) * 9 * ease, -k * 46));
  }
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
  curve.arcLengthDivisions = 3000;
  const length = curve.getLength();
  const pointAt = (arc: number, out = new THREE.Vector3()) => curve.getPointAt(clamp(arc / length), out);
  const tangentAt = (arc: number, out = new THREE.Vector3()) => curve.getTangentAt(clamp(arc / length), out);

  /* --------------------------------------------------------------- uniforms */
  const shared = {
    uTime: { value: 0 },
    uCam: { value: 0 },
    uLen: { value: length },
    uEnd: { value: 0 },
    uAccent: { value: new THREE.Color('#a9b8ff') },
    uAccentAmt: { value: 0 },
    uPx: { value: pixelRatio },
  };

  /* ----------------------------------------------------------------- tunnel */
  const tubeGeometry = track(new THREE.TubeGeometry(curve, 720, TUBE_R, 80, false));
  const tubeMaterial = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: shared,
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform float uTime,uCam,uLen,uEnd,uAccentAmt; uniform vec3 uAccent;
        ${NOISE_GLSL}
        void main(){
          float along=vUv.x*uLen; float ang=vUv.y*6.2831853;
          vec3 p=vec3(cos(ang)*2.1,sin(ang)*2.1,along*0.042);
          float t=uTime*0.035;
          vec2 w=vec2(fbm(p+vec3(0.,0.,t)),fbm(p+vec3(5.2,1.3,-t)));
          float n=fbm(p+1.7*vec3(w,0.)+vec3(0.,0.,t));
          float vein=pow(1.-abs(2.*n-1.),14.);
          float vein2=pow(1.-abs(2.*fbm(p*2.2+vec3(w*2.,0.)+vec3(3.,1.,-t*1.6))-1.),24.);
          float st=noise(vec3(ang*26.,along*0.035,uTime*0.04));
          float streak=pow(st,8.)*(.35+.65*noise(vec3(ang*2.5,along*.015,1.)));
          float dist=abs(along-uCam);
          float fog=exp(-dist*0.0085);
          float near=exp(-dist*0.03);
          vec3 cool=vec3(.58,.68,1.);
          vec3 tint=mix(cool,uAccent,uAccentAmt);
          vec3 col=vec3(.002,.0025,.005)+vec3(.006,.007,.012)*n;
          col+=tint*(vein*.20+vein2*.30)+mix(vec3(.85,.9,1.),tint,.45)*streak*.07;
          col*=fog*(.45+.8*near);
          // the far end warms up as we approach the light
          col+=vec3(1.,.82,.62)*uEnd*near*(.10+vein*.5)*smoothstep(uLen*.7,uLen*.95,along);
          gl_FragColor=vec4(col,1.);
        }`,
    }),
  );
  scene.add(new THREE.Mesh(tubeGeometry, tubeMaterial));

  /* ------------------------------------------------------------------- dust */
  const dustCount = coarse ? 7000 : 16000;
  const dustPos = new Float32Array(dustCount * 3);
  const dustArc = new Float32Array(dustCount);
  const dustSize = new Float32Array(dustCount);
  const dustPhase = new Float32Array(dustCount);
  const fp = new THREE.Vector3(), fn = new THREE.Vector3(), fb = new THREE.Vector3();
  for (let i = 0; i < dustCount; i++) {
    const arc = Math.random() * (length - 4);
    const idx = Math.round((arc / length) * 720);
    fp.copy(pointAt(arc));
    fn.copy(tubeGeometry.normals[idx]);
    fb.copy(tubeGeometry.binormals[idx]);
    const a = Math.random() * Math.PI * 2;
    const r = TUBE_R * Math.pow(Math.random(), 0.65) * 0.94;
    dustPos.set([fp.x + fn.x * Math.cos(a) * r + fb.x * Math.sin(a) * r, fp.y + fn.y * Math.cos(a) * r + fb.y * Math.sin(a) * r, fp.z + fn.z * Math.cos(a) * r + fb.z * Math.sin(a) * r], i * 3);
    dustArc[i] = arc;
    dustSize[i] = Math.pow(Math.random(), 3);
    dustPhase[i] = Math.random();
  }
  const dustGeometry = track(new THREE.BufferGeometry());
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeometry.setAttribute('aArc', new THREE.BufferAttribute(dustArc, 1));
  dustGeometry.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1));
  dustGeometry.setAttribute('aPhase', new THREE.BufferAttribute(dustPhase, 1));
  const dustMaterial = track(
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
      vertexShader: /* glsl */ `
        attribute float aArc,aSize,aPhase; uniform float uTime,uCam,uPx,uAccentAmt; varying float vB; varying float vA;
        void main(){
          vec4 mv=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*mv;
          float d=-mv.z;
          gl_PointSize=clamp((0.55+aSize*3.2)*uPx*70./max(d,1.),1.,7.*uPx);
          float tw=.65+.35*sin(uTime*(.6+aPhase*1.6)+aPhase*60.);
          vB=(.25+aSize*1.1)*tw*exp(-abs(aArc-uCam)*0.012)*smoothstep(1.2,6.,d);
          vA=aPhase;
        }`,
      fragmentShader: /* glsl */ `
        varying float vB; varying float vA; uniform vec3 uAccent; uniform float uAccentAmt;
        void main(){
          float d=length(gl_PointCoord-.5);
          float a=smoothstep(.5,.0,d); a*=a;
          vec3 c=mix(vec3(.82,.88,1.),uAccent,uAccentAmt*step(.55,vA)*.8);
          gl_FragColor=vec4(c*vB*1.4,a*clamp(vB,0.,1.));
        }`,
    }),
  );
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  dust.frustumCulled = false;
  scene.add(dust);

  /* ------------------------------------------------------------------- ribs */
  const ribSpacing = 5.5;
  const ribCount = Math.floor((length - 10) / ribSpacing);
  const ribGeometry = track(new THREE.TorusGeometry(TUBE_R - 0.18, 0.028, 5, 180));
  const ribArc = new Float32Array(ribCount);
  const ribs = new THREE.InstancedMesh(ribGeometry, undefined as unknown as THREE.Material, ribCount);
  const m4 = new THREE.Matrix4(), tg = new THREE.Vector3(), nm = new THREE.Vector3(), bn = new THREE.Vector3(), pt = new THREE.Vector3();
  for (let i = 0; i < ribCount; i++) {
    const arc = 6 + i * ribSpacing;
    const idx = Math.round((arc / length) * 720);
    pointAt(arc, pt);
    tangentAt(arc, tg);
    nm.copy(tubeGeometry.normals[idx]);
    bn.crossVectors(tg, nm).normalize();
    nm.crossVectors(bn, tg).normalize();
    m4.makeBasis(nm, bn, tg).setPosition(pt);
    ribs.setMatrixAt(i, m4);
    ribArc[i] = arc;
  }
  ribGeometry.setAttribute('aArc', new THREE.InstancedBufferAttribute(ribArc, 1));
  ribs.material = track(
    new THREE.ShaderMaterial({
      uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute float aArc; varying float vArc; void main(){ vArc=aArc; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        varying float vArc; uniform float uTime,uCam,uAccentAmt; uniform vec3 uAccent;
        void main(){
          float d=abs(vArc-uCam);
          float pulse=pow(.5+.5*sin(vArc*.045-uTime*.55),10.);
          float b=(.05+pulse*.9)*exp(-d*.011);
          b*=smoothstep(2.,10.,vArc-uCam+6.);
          vec3 c=mix(vec3(.75,.84,1.),uAccent,uAccentAmt*.8);
          gl_FragColor=vec4(c*b*1.6,b);
        }`,
    }),
  );
  ribs.frustumCulled = false;
  scene.add(ribs);

  /* ---------------------------------------------------------------- the end */
  const endGlowMaterial = track(
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAmt: { value: 0 } },
      vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vP; uniform float uAmt; void main(){ float r=length(vP)/20.; float g=exp(-r*r*5.5)*1.6+exp(-r*3.2)*.35; vec3 c=vec3(1.,.9,.74)*g*uAmt; gl_FragColor=vec4(c,clamp(g*uAmt,0.,1.)); }`,
    }),
  );
  const endGeometry = track(new THREE.PlaneGeometry(40, 40));
  const endGlow = new THREE.Mesh(endGeometry, endGlowMaterial);
  pointAt(END_ARC + 6, endGlow.position);
  endGlow.lookAt(pointAt(END_ARC - 40));
  scene.add(endGlow);

  /* ---------------------------------------------------------------- stations */
  const tileVertex = /* glsl */ `
    attribute vec2 aCell; attribute vec4 aRand;
    uniform vec2 uSize; uniform vec2 uGrid; uniform float uAssemble,uExplode,uBend;
    varying vec2 vUv; varying vec2 vLocal; varying float vMove; varying float vShade;
    mat3 rot(vec3 axis,float a){ axis=normalize(axis); float s=sin(a),c=cos(a),o=1.-c;
      return mat3(o*axis.x*axis.x+c, o*axis.x*axis.y-axis.z*s, o*axis.z*axis.x+axis.y*s,
                  o*axis.x*axis.y+axis.z*s, o*axis.y*axis.y+c, o*axis.y*axis.z-axis.x*s,
                  o*axis.z*axis.x-axis.y*s, o*axis.y*axis.z+axis.x*s, o*axis.z*axis.z+c); }
    void main(){
      vec2 cellSize=uSize/uGrid;
      vec3 local=vec3(position.xy*cellSize*1.004,0.);
      vec2 c=(aCell-.5)*uSize;
      float delay=aRand.x*.5+length(aCell-.5)*.35;
      float e=clamp(uAssemble*1.9-delay,0.,1.); e=1.-pow(1.-e,3.);
      vec3 scatter=vec3(c*(1.5+aRand.y*1.8)+(aRand.zw-.5)*12.,-14.-aRand.w*34.);
      vec3 axis=aRand.yzw*2.-1.+vec3(.01);
      float ang=(1.-e)*(3.+aRand.x*7.)*(aRand.z>.5?1.:-1.);
      float bendZ=-uBend*pow(c.x/(uSize.x*.5),2.);
      vec3 centre=mix(scatter,vec3(c,bendZ),e);
      float slope=atan(-2.*uBend*c.x/(uSize.x*.5*uSize.x*.5));
      float s=e;
      local=rot(vec3(0.,1.,0.),slope*e)*local;
      local=rot(axis,ang)*local;
      // burst
      float xd=clamp(uExplode*1.55-aRand.x*.55,0.,1.); float ex=xd*xd;
      vec2 lat=normalize(c+(aRand.zw-.5)*1.8+vec2(.001))*(9.+aRand.x*16.);
      vec3 burst=vec3(lat,-(2.+aRand.y*14.))*ex;
      local=rot(vec3(aRand.w-.5,aRand.z-.5,aRand.y-.2),ex*(5.+aRand.x*9.))*local;
      s*=1.-smoothstep(.6,1.,xd);
      vec3 pos=centre+burst+local*s;
      vUv=aCell+(uv-.5)/uGrid;
      vLocal=uv;
      vMove=clamp((1.-e)*1.6+xd*2.,0.,1.);
      vShade=.5+.5*dot(normalize(rot(axis,ang)*vec3(0.,0.,1.)),vec3(0.3,0.5,.8));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
    }`;
  const tileFragment = /* glsl */ `
    uniform sampler2D uTex; uniform vec3 uAccent; uniform float uTime,uBright,uAssemble;
    varying vec2 vUv; varying vec2 vLocal; varying float vMove; varying float vShade;
    void main(){
      vec3 col=texture2D(uTex,vUv).rgb*uBright;
      vec2 d=min(vLocal,1.-vLocal); float edge=smoothstep(.09,0.,min(d.x,d.y));
      col=mix(col,col*vShade*1.2,vMove*.6);
      col+=uAccent*edge*vMove*2.6;
      // slow glass sheen across the assembled screen
      float sheen=smoothstep(.0,1.,sin((vUv.x*1.2+vUv.y*.8)*3.+uTime*.35)*.5+.5);
      col+=uAccent*sheen*.035*(1.-vMove);
      // soft vignette so the screen sits inside the dark
      vec2 q=vUv-.5; col*=1.-dot(q,q)*.35;
      gl_FragColor=vec4(col,1.);
    }`;
  const plateVertex = /* glsl */ `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
  const plateFragment = /* glsl */ `
    varying vec2 vP; uniform vec2 uHalf; uniform float uAmt,uTime; uniform vec3 uAccent;
    float sd(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
    void main(){
      float d=sd(vP,uHalf,.22);
      float edge=smoothstep(.05,0.,abs(d));
      float glow=exp(-max(d,0.)*1.5);
      float halo=exp(-max(d,0.)*.35)*.22;
      float a=(edge*1.2+glow*.38+halo)*uAmt*step(0.,d+.06);
      gl_FragColor=vec4(uAccent*a*1.5,a);
    }`;

  type Station = {
    root: THREE.Group;
    screen: THREE.Group;
    hit: THREE.Mesh;
    tiles: THREE.ShaderMaterial;
    plate: THREE.ShaderMaterial;
    rings: THREE.MeshBasicMaterial[];
    accent: THREE.Color;
    loaded: boolean;
  };
  const stations: Station[] = [];
  const loader = new THREE.TextureLoader();
  let disposed = false;
  const layout = { offX: 0, offY: 0, fit: 1 };

  const rand4 = new Float32Array(COLS * ROWS * 4);
  const cells = new Float32Array(COLS * ROWS * 2);
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      cells.set([(c + 0.5) / COLS, 1 - (r + 0.5) / ROWS], i * 2);
      rand4.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    }
  const tileGeometry = track(new THREE.PlaneGeometry(1, 1));
  tileGeometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
  tileGeometry.setAttribute('aRand', new THREE.InstancedBufferAttribute(rand4, 4));
  const plateGeometry = track(new THREE.PlaneGeometry(SCREEN_W + 9, SCREEN_H + 9));
  const hitGeometry = track(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H));

  const ready = Promise.all(
    projects.map(async (project, index) => {
      const texture = await loader.loadAsync(coarse ? project.thumb : project.image);
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      track(texture);
      const accent = new THREE.Color(project.accent);

      const root = new THREE.Group();
      const arc = STATIONS[index];
      pointAt(arc, root.position);
      const t = tangentAt(arc);
      root.lookAt(root.position.clone().sub(t));
      root.visible = false;
      scene.add(root);

      const screen = new THREE.Group();
      root.add(screen);

      const tiles = track(
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: {
            uTex: { value: texture }, uAccent: { value: accent.clone() }, uTime: shared.uTime,
            uSize: { value: new THREE.Vector2(SCREEN_W, SCREEN_H) }, uGrid: { value: new THREE.Vector2(COLS, ROWS) },
            uAssemble: { value: 0 }, uExplode: { value: 0 }, uBend: { value: 0.45 }, uBright: { value: 0.92 },
          },
          vertexShader: tileVertex, fragmentShader: tileFragment,
        }),
      );
      const mesh = new THREE.InstancedMesh(tileGeometry, tiles, COLS * ROWS);
      mesh.frustumCulled = false;
      screen.add(mesh);

      const plate = track(
        new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uHalf: { value: new THREE.Vector2(SCREEN_W / 2 + 0.14, SCREEN_H / 2 + 0.14) }, uAmt: { value: 0 }, uTime: shared.uTime, uAccent: { value: accent.clone() } },
          vertexShader: plateVertex, fragmentShader: plateFragment,
        }),
      );
      const plateMesh = new THREE.Mesh(plateGeometry, plate);
      plateMesh.position.z = -0.12;
      plateMesh.renderOrder = -1;
      screen.add(plateMesh);

      const hit = new THREE.Mesh(hitGeometry, new THREE.MeshBasicMaterial({ visible: false }));
      screen.add(hit);

      // gate rings the camera flies through
      const rings: THREE.MeshBasicMaterial[] = [];
      [[12.6, 0.07, 0], [13.15, 0.03, -2.4], [12.0, 0.03, 2.4]].forEach(([r, w, z]) => {
        const g = track(new THREE.TorusGeometry(r, w, 8, 220));
        const mat = track(new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(2.4), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        const ring = new THREE.Mesh(g, mat);
        ring.position.z = z;
        root.add(ring);
        rings.push(mat);
      });

      stations[index] = { root, screen, hit, tiles, plate, rings, accent, loaded: true };
    }),
  ).then(() => undefined);

  /* ------------------------------------------------------------ post stack */
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: coarse ? 0 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.6, 0.9);
  composer.addPass(bloom);
  const finalPass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVel: { value: 0 }, uAspect: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform float uTime,uVel,uAspect; uniform vec2 uRes; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec2 c=vUv-.5; float r=length(c*vec2(uAspect,1.));
        float ca=.0004+r*r*.0028+uVel*r*.016;
        vec2 d=normalize(c+vec2(1e-5))*ca;
        vec3 col;
        if(uVel>.015){
          col=vec3(0.); float blur=uVel*.07;
          for(int i=0;i<7;i++){ float f=float(i)/6.; vec2 o=-c*blur*f;
            col.r+=texture2D(tDiffuse,vUv+o+d).r; col.g+=texture2D(tDiffuse,vUv+o).g; col.b+=texture2D(tDiffuse,vUv+o-d).b; }
          col/=7.;
        } else {
          col=vec3(texture2D(tDiffuse,vUv+d).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-d).b);
        }
        float vig=1.-smoothstep(.32,1.05,r*1.1);
        col*=mix(.32,1.,vig);
        col*=mix(vec3(1.),vec3(.97,1.,1.05),.6);
        col+=(h(vUv*uRes+fract(uTime)*91.7)-.5)*.02;
        gl_FragColor=vec4(max(col,0.),1.);
      }`,
  });
  composer.addPass(finalPass);
  composer.addPass(new OutputPass());
  track(composer as unknown as { dispose(): void });
  track(rt);

  /* ---------------------------------------------------------------- resize */
  const size = new THREE.Vector2();
  const DWELL_DIST = 14;
  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.getDrawingBufferSize(size);
    finalPass.uniforms.uRes.value.copy(size);
    finalPass.uniforms.uAspect.value = w / h;
    shared.uPx.value = pixelRatio;
    const visH = 2 * DWELL_DIST * Math.tan(THREE.MathUtils.degToRad(26));
    const visW = visH * camera.aspect;
    if (camera.aspect < 0.95) {
      layout.fit = Math.min(1, (visW * 0.92) / SCREEN_W);
      layout.offX = 0;
      layout.offY = visH * 0.16;
    } else {
      layout.fit = Math.min(1, (visW * 0.52) / SCREEN_W);
      layout.offX = visW / 2 - (layout.fit * SCREEN_W) / 2 - visW * 0.055;
      layout.offY = 0;
    }
  };
  resize();
  window.addEventListener('resize', resize);

  /* ----------------------------------------------------------------- input */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let targetX = 0, targetY = 0, px = 0, py = 0;
  let activeStation = -1, hovered = -1;
  const pick = (cx: number, cy: number) => {
    if (activeStation < 0 || !stations[activeStation]) return -1;
    ndc.set((cx / window.innerWidth) * 2 - 1, 1 - (cy / window.innerHeight) * 2);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObject(stations[activeStation].hit).length ? activeStation : -1;
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    targetX = (e.clientX / window.innerWidth - 0.5) * 2;
    targetY = (e.clientY / window.innerHeight - 0.5) * 2;
    const el = e.target as HTMLElement;
    const over = el.closest && el.closest('a, button, dialog, nav, [data-ui]') ? -1 : pick(e.clientX, e.clientY);
    if (over !== hovered) { hovered = over; opts.onHover(over); }
  };
  const onClick = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('a, button, dialog, nav, [data-ui]')) return;
    const i = pick(e.clientX, e.clientY);
    if (i >= 0) opts.onSelect(i);
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('click', onClick);

  /* --------------------------------------------------------------- quality */
  let frames = 0, ema = 16, level = 2;
  const lowerQuality = () => {
    if (level === 2) { level = 1; pixelRatio = Math.max(1, pixelRatio * 0.75); resize(); }
    else if (level === 1) { level = 0; bloom.enabled = false; }
  };

  /* ---------------------------------------------------------------- render */
  const pos = new THREE.Vector3(), ahead = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up2 = new THREE.Vector3(), look = new THREE.Vector3();
  const WORLD_UP = new THREE.Vector3(0, 1, 0);
  const tmpColor = new THREE.Color();
  const neutral = new THREE.Color('#a9b8ff');
  const warm = new THREE.Color('#ffd9a8');
  let lastFov = 0;

  function render(s: FrameState) {
    const { p, arc, vel, time, dt, intro } = s;
    // pointer smoothing
    const k = 1 - Math.exp(-dt * 3.2);
    px += (targetX - px) * k;
    py += (targetY - py) * k;
    const par = reduce ? 0 : 1;

    // camera rig along the curve
    pointAt(arc, pos);
    // look straight at the gate while reading it, so the screen is truly centred on any aspect ratio
    let lookDist = 32;
    for (const a of STATIONS) {
      const d = a - arc;
      if (d > -2) { lookDist = 32 + (Math.max(d, 10) - 32) * smooth(42, 24, d) * smooth(-2, 8, d); break; }
    }
    pointAt(arc + lookDist, ahead);
    fwd.subVectors(ahead, pos).normalize();
    right.crossVectors(fwd, WORLD_UP).normalize();
    up2.crossVectors(right, fwd).normalize();
    camera.position.copy(pos).addScaledVector(right, px * 1.7 * par).addScaledVector(up2, -py * 1.1 * par);
    look.copy(ahead).addScaledVector(right, px * 4.2 * par).addScaledVector(up2, -py * 2.6 * par);
    let nearDwell = 999;
    for (const a of STATIONS) nearDwell = Math.min(nearDwell, Math.abs(arc - (a - 14)));
    const roll = reduce ? 0 : Math.sin(arc * 0.014) * 0.16 * clamp(nearDwell / 26) + (1 - intro) * 0.4;
    camera.up.copy(WORLD_UP).applyAxisAngle(fwd, roll);
    camera.lookAt(look);
    const fov = 52 + (reduce ? 0 : vel * 12) + (1 - intro) * 38;
    if (Math.abs(fov - lastFov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); lastFov = fov; }

    // accent follows the nearest gate
    let wSum = 0;
    tmpColor.set(0x000000);
    const endAmt = smooth(0.8, 0.93, p);
    stations.forEach((st, i) => {
      const w = Math.exp(-Math.pow((arc - STATIONS[i]) / 48, 2));
      wSum += w;
      tmpColor.r += st.accent.r * w; tmpColor.g += st.accent.g * w; tmpColor.b += st.accent.b * w;
    });
    if (wSum > 0.0001) tmpColor.multiplyScalar(1 / wSum);
    else tmpColor.copy(neutral);
    tmpColor.lerp(neutral, 1 - clamp(wSum));
    tmpColor.lerp(warm, endAmt);
    shared.uAccent.value.lerp(tmpColor, 1 - Math.exp(-dt * 4));
    shared.uAccentAmt.value = clamp(wSum * 0.9 + endAmt * 0.6, 0, 0.95);
    shared.uTime.value = time;
    shared.uCam.value = arc;
    shared.uEnd.value = endAmt;
    endGlowMaterial.uniforms.uAmt.value = smooth(0.78, 0.94, p) * 1.25;

    // stations
    let active = -1;
    stations.forEach((st, i) => {
      if (!st) return;
      const dist = STATIONS[i] - arc;
      const assemble = smooth(80, 24, dist);
      const explode = smooth(12, -6, dist);
      st.root.visible = dist > -16 && dist < 100;
      if (!st.root.visible) return;
      const act = assemble * (1 - explode);
      if (assemble > 0.98 && explode < 0.02) active = i;
      const glide = smooth(13, 2, dist);
      const float = reduce ? 0 : Math.sin(time * 0.6 + i * 2) * 0.12 * act;
      st.screen.position.set(layout.offX * (1 - glide), layout.offY * (1 - glide) + float, 0);
      st.screen.scale.setScalar(layout.fit + (1 - layout.fit) * glide);
      st.screen.rotation.set(py * 0.06 * act * par, px * 0.1 * act * par, 0);
      st.tiles.uniforms.uAssemble.value = assemble;
      st.tiles.uniforms.uExplode.value = explode;
      st.plate.uniforms.uAmt.value = act * (0.75 + 0.25 * Math.sin(time * 1.4 + i));
      const flash = Math.exp(-Math.pow((dist - 2) / 6, 2));
      st.rings.forEach((m, n) => { m.opacity = clamp(smooth(95, 30, dist) * (0.12 + n * 0.02) + flash * 0.9 * (n === 0 ? 1 : 0.5)); });
    });
    activeStation = active;
    if (active < 0 && hovered !== -1) { hovered = -1; opts.onHover(-1); }

    finalPass.uniforms.uTime.value = time;
    finalPass.uniforms.uVel.value = reduce ? 0 : vel;

    // adaptive quality (skipped when forced high)
    if (!opts.forceHigh && s.intro >= 1) {
      frames++;
      ema += (dt * 1000 - ema) * 0.05;
      if (frames > 150 && ema > 30 && level > 0) { lowerQuality(); frames = 60; ema = 16; }
    }
    composer.render(dt);
  }

  return {
    ready: ready.then(() => { render({ p: 0, arc: 0, vel: 0, time: 0, dt: 0.016, intro: 0 }); }),
    render,
    dispose() {
      disposed = true;
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('click', onClick);
      disposables.forEach((d) => { try { d.dispose(); } catch { /* noop */ } });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
