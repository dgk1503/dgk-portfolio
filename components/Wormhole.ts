import * as THREE from 'three';
import { projects } from './projects';

type Tile = { mesh: THREE.Mesh; x: number; y: number; phase: number };
export function createWormhole(container: HTMLElement, onProjectSelect: (index: number) => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearColor(0x050506);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 180);
  const resources: { dispose(): void }[] = [];
  const uniforms = { time: { value: 0 }, travel: { value: 0 }, end: { value: 0 } };
  const tubeGeometry = new THREE.CylinderGeometry(10, 10, 210, 128, 250, true);
  tubeGeometry.rotateX(Math.PI / 2);
  tubeGeometry.translate(0, 0, -75);
  const tubeMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, uniforms,
    vertexShader: `varying vec3 vPosition; varying vec2 vUv; uniform float time;
    void main(){ vec3 p=position; float a=atan(p.y,p.x); float wave=sin(p.z*.16+a*3.+time*.13)*.65+sin(p.z*.33-a*5.+time*.09)*.28; p.xy*=1.+wave*.15; vPosition=p; vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec3 vPosition; varying vec2 vUv; uniform float time; uniform float travel; uniform float end;
    void main(){ float a=atan(vPosition.y,vPosition.x); float w=sin(vPosition.z*.19+a*3.+time*.12); float ridges=pow(.5+.5*w,7.); float grain=fract(sin(dot(vUv,vec2(127.1,311.7)))*43758.5453); float lines=pow(.5+.5*sin(vPosition.z*9.+sin(a*5.+vPosition.z*.2)*2.),48.); float distance=abs(vPosition.z+travel); float fog=exp(-distance*.025); float light=(.012+ridges*.055+lines*.022+grain*.009)*fog*(1.-end*.9); gl_FragColor=vec4(vec3(light)*vec3(.94,.96,1.),1.); }`
  });
  scene.add(new THREE.Mesh(tubeGeometry,tubeMaterial)); resources.push(tubeGeometry,tubeMaterial);
  const count=25000;
  const positions=new Float32Array(count*3);
  const sizes=new Float32Array(count);
  for(let i=0;i<count;i++) {
    const a=Math.random()*Math.PI*2, z=30-Math.random()*205;
    const r=8.3+Math.random()*3.4+Math.sin(z*.16+a*3.)*.8;
    positions.set([Math.cos(a)*r,Math.sin(a)*r,z],i*3);
    sizes[i]=Math.random();
  }
  const particlesGeometry=new THREE.BufferGeometry();
  particlesGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  particlesGeometry.setAttribute('size',new THREE.BufferAttribute(sizes,1));
  const particlesMaterial=new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms,
    vertexShader:`attribute float size; varying float brightness; uniform float time; uniform float end;
    void main(){ vec3 p=position; float a=atan(p.y,p.x); p.xy*=1.+sin(p.z*.16+a*3.+time*.13)*.045; vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp((28.+size*70.)/max(1.,-mv.z),.7,4.0); brightness=(.3+size*.7)*exp(-max(0.,-mv.z)*.018)*(1.-end*.6); }`,
    fragmentShader:`varying float brightness; void main(){ float d=length(gl_PointCoord-.5); float alpha=smoothstep(.5,.07,d)*brightness; gl_FragColor=vec4(.88,.91,1.,alpha); }`
  });
  scene.add(new THREE.Points(particlesGeometry,particlesMaterial)); resources.push(particlesGeometry,particlesMaterial);
  const walls: { group: THREE.Group; tiles: Tile[] }[]=[];
  const loader=new THREE.TextureLoader(); let disposed=false;
  const ready=Promise.all(projects.map(async(project,index)=> {
    const texture=await loader.loadAsync(project.image);
    if(disposed){texture.dispose();return;}
    texture.colorSpace=THREE.SRGBColorSpace; texture.anisotropy=renderer.capabilities.getMaxAnisotropy(); resources.push(texture);
    const group=new THREE.Group(); group.position.z=project.z; scene.add(group);
    const tiles:Tile[]=[]; const cols=12,rows=8,width=13.8,height=9.06;
    for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
      const geometry=new THREE.BoxGeometry(width/cols-.035,height/rows-.035,.11);
      // Each front face samples its own section of the shared homepage texture.
      const uv=geometry.attributes.uv;
      for(let j=16;j<20;j++) uv.setXY(j,(col+uv.getX(j))/cols,1-(row+1-uv.getY(j))/rows);
      const front=new THREE.MeshBasicMaterial({map:texture});
      const edge=new THREE.MeshStandardMaterial({color:0x25262a,metalness:.7,roughness:.3});
      const mesh=new THREE.Mesh(geometry,[edge,edge,edge,edge,front,edge]);
      const x=(col-(cols-1)/2)*width/cols, y=((rows-1)/2-row)*height/rows;
      mesh.position.set(x,y,0); group.add(mesh); tiles.push({mesh,x,y,phase:Math.random()}); resources.push(geometry,front,edge);
    }
    walls[index]={group,tiles};
  }));
  scene.add(new THREE.AmbientLight(0xffffff,2));
  const light=new THREE.PointLight(0xffffff,30,30); scene.add(light);
  const raycaster = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const selectProject = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest('a, button, dialog, nav')) return;
    cursor.set(event.clientX / window.innerWidth * 2 - 1, 1 - event.clientY / window.innerHeight * 2);
    raycaster.setFromCamera(cursor, camera);
    walls.forEach(({ group, tiles }, index) => {
      const distance = camera.position.z - group.position.z;
      if (group.visible && distance > 10 && distance < 24 && raycaster.intersectObjects(tiles.map(tile => tile.mesh)).length) {
        onProjectSelect(index);
      }
    });
  };
  window.addEventListener('click', selectProject);
  let pointerX=0,pointerY=0;
  const pointer=(event:PointerEvent)=>{pointerX=(event.clientX/window.innerWidth-.5)*.22;pointerY=(event.clientY/window.innerHeight-.5)*.15;};
  window.addEventListener('pointermove',pointer);
  const resize=()=>{renderer.setSize(window.innerWidth,window.innerHeight);camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();}; resize(); window.addEventListener('resize',resize);
  function render(progress:number,elapsed:number) {
    const stops=[[0,0],[.35,3],[.95,20],[1.3,21],[1.95,54],[2.3,55],[2.95,88],[3.3,89],[4,129]];
    const segment=stops.findIndex((s,i)=>i<stops.length-1&&progress>=s[0]&&progress<=stops[i+1][0]);
    const i=Math.max(0,segment), t=THREE.MathUtils.clamp((progress-stops[i][0])/(stops[i+1][0]-stops[i][0]),0,1);
    const travel=THREE.MathUtils.lerp(stops[i][1],stops[i+1][1],t*t*(3-2*t));
    camera.position.set(pointerX,pointerY,-travel); camera.lookAt(0,0,-travel-30); light.position.copy(camera.position);
    uniforms.time.value=elapsed;uniforms.travel.value=travel;uniforms.end.value=THREE.MathUtils.smoothstep(progress,3.6,4);
    walls.forEach(({group,tiles})=>{
      const distance=-group.position.z-travel;
      group.visible=distance>-18&&distance<35&&progress>.35;
      const peel=THREE.MathUtils.smoothstep(10-distance,0,17);
      for(const tile of tiles) {
        const radial=Math.sqrt(tile.x*tile.x+tile.y*tile.y);
        const amount=peel*(1.05+tile.phase*.25);
        const angle=Math.atan2(tile.y,tile.x);
        tile.mesh.position.set(tile.x+Math.cos(angle)*amount*12,tile.y+Math.sin(angle)*amount*10-amount*amount*2,-amount*(2+radial*.4));
        tile.mesh.rotation.set(Math.sin(angle)*amount*1.6,-Math.cos(angle)*amount*1.6,amount*(tile.phase-.5));
      }
    });
    renderer.render(scene,camera);
  }
  return {ready,render,dispose(){disposed=true;window.removeEventListener('click', selectProject);window.removeEventListener('resize',resize);window.removeEventListener('pointermove',pointer);resources.forEach(r=>r.dispose());renderer.dispose();renderer.domElement.remove();}};
}
