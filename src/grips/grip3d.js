// A ball and hand you can turn. Hand shape: WebXR generic hand (MIT, Amazon), posed on a true-size ball (2.9 in across).
// Ball frame: x = index finger side, y = up, z = toward the plate. Lengths in meters.
import * as THREE from 'three';
import D from './data.json';

const R=.0368,rad=d=>d*Math.PI/180,V=(x,y,z)=>new THREE.Vector3(x,y,z),M4=()=>new THREE.Matrix4();
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
const P0=new Float32Array(bytes(D.v)),TRI=new Uint16Array(bytes(D.t)),JI=new Uint8Array(bytes(D.ji)),JW=new Float32Array(bytes(D.jw)),NV=P0.length/3;
const mat=a=>M4().set(...a),BIND=D.bind.map(mat),INV=BIND.map(m=>m.clone().invert()),LOC=BIND.map((m,i)=>D.par[i]<0?m.clone():INV[D.par[i]].clone().multiply(m));
const G0=M4().set(D.G0[0],D.G0[1],D.G0[2],0,D.G0[3],D.G0[4],D.G0[5],0,D.G0[6],D.G0[7],D.G0[8],0,0,0,0,1);
// Joint angles to joint positions. The same order the grips were fitted with.
function fk(p){const X=a=>M4().makeRotationX(-a),Y=a=>M4().makeRotationY(a),L={},C=D.ch;
  L[C[0][0]]=Y(p[7]).multiply(X(p[6])).multiply(M4().makeRotationZ(p[8]));L[C[0][1]]=Y(p[10]).multiply(X(p[9]));L[C[0][2]]=X(p[11]);
  for(let f=0;f<4;f++){const q=12+4*f,a=C[f+1];L[a[1]]=Y(p[q+1]).multiply(X(p[q]));L[a[2]]=X(p[q+2]);L[a[3]]=X(p[q+3])}
  L[C[3][0]]=X(p[28]);L[C[4][0]]=X(p[29]);
  const W=[];for(const i of D.order){const m=D.par[i]<0?LOC[i].clone():W[D.par[i]].clone().multiply(LOC[i]);W[i]=L[i]?m.multiply(L[i]):m}return W}
// Where each point of a fingertip sits on its last bone, so the nail can be drawn on it.
const nail=new Float32Array(NV*3);
{const tips=D.ch.map(c=>c[c.length-2]),v=V(0,0,0);for(let i=0;i<NV;i++){nail[i*3+1]=-1;const f=tips.indexOf(JI[i*4]);if(f<0||JW[i*4]<.5)continue;
  v.fromArray(P0,i*3).applyMatrix4(INV[tips[f]]);nail.set([v.x/(f?.0054:.0068),v.y*1000,(v.z+(f===4?.0165:.0183))/(f?.0054:.006)],i*3)}}
const toBall=p=>{const r=V(p[3],p[4],p[5]),t=r.length()||1e-9,g=G0.clone().multiply(M4().makeRotationAxis(r.divideScalar(t),t));g.setPosition(p[0],p[1],p[2]);return g.invert()};

function ball(pitch){
  const g=new THREE.Group(),s=new THREE.Mesh(new THREE.SphereGeometry(R,72,48),new THREE.MeshStandardMaterial({color:'#f6f2e8',roughness:.58}));s.castShadow=s.receiveShadow=true;g.add(s);
  const A=.42,q=D.pitches[pitch].seam,m=M4().set(q[0],q[1],q[2],0,q[3],q[4],q[5],0,q[6],q[7],q[8],0,0,0,0,1);
  const at=t=>{const a=Math.PI/2-(Math.PI/2-A)*Math.cos(t),b=t/2+A*Math.sin(2*t);return V(Math.sin(a)*Math.cos(b),Math.sin(a)*Math.sin(b),Math.cos(a)).applyMatrix4(m)};
  const pts=[...Array(401)].map((_,i)=>at(i/400*4*Math.PI)),curve=new THREE.CatmullRomCurve3(pts.slice(0,400),true);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(0,400).map(p=>p.clone().multiplyScalar(R*.9995)),true),500,.00042,6,true),new THREE.MeshStandardMaterial({color:'#b9ad97',roughness:.9})));
  // 108 double stitches: a V across the seam each time.
  const st=new THREE.InstancedMesh(new THREE.CapsuleGeometry(.00046,.0034,4,8),new THREE.MeshStandardMaterial({color:'#c3182b',roughness:.55}),216),x=M4(),L=curve.getSpacedPoints(108*4);
  for(let i=0;i<108;i++)for(const k of[0,1]){const p=L[i*4].clone().normalize(),t=L[i*4+1].clone().sub(L[i*4]).normalize(),n=p.clone().cross(t).multiplyScalar(k?1:-1),d=n.clone().multiplyScalar(.86).addScaledVector(t,.5).normalize(),
    c=p.clone().multiplyScalar(R).addScaledVector(n,.0019).addScaledVector(t,.0011).normalize().multiplyScalar(R*1.004),z=p,w=d.clone().cross(z).normalize();x.makeBasis(w,d,w.clone().cross(d));x.setPosition(c);st.setMatrixAt(i*2+k,x)}
  st.castShadow=true;g.add(st);return g}
const disc=(dir,r,c,o=1)=>{const n=V(...dir).normalize(),m=new THREE.Mesh(new THREE.CircleGeometry(r,40),new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}));
  const p=m.geometry.attributes.position,q=new THREE.Quaternion().setFromUnitVectors(V(0,0,1),n),v=V(0,0,0);for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyQuaternion(q).addScaledVector(n,R).normalize().multiplyScalar(R*1.016);p.setXYZ(i,v.x,v.y,v.z)}m.renderOrder=1;return m};

export function gripView(el,o){
  const sc=new THREE.Scene(),re=new THREE.WebGLRenderer({antialias:true,alpha:true}),cam=new THREE.PerspectiveCamera(24,1,.05,3);
  re.setPixelRatio(Math.min(devicePixelRatio,2));re.shadowMap.enabled=true;re.shadowMap.type=THREE.PCFSoftShadowMap;el.prepend(re.domElement);re.domElement.setAttribute('role','img');
  sc.add(new THREE.HemisphereLight('#ffffff','#9fb0c2',.62*Math.PI));
  const key=new THREE.DirectionalLight('#fff3e2',.85*Math.PI);key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-.13,right:.13,top:.13,bottom:-.16,near:.1,far:1});key.shadow.bias=-.0004;key.shadow.normalBias=.0012;key.shadow.radius=4;sc.add(key,key.target);
  const root=new THREE.Group(),turn=new THREE.Group();sc.add(root);root.add(turn);
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(NV*3),3));geo.setAttribute('nail',new THREE.BufferAttribute(nail,3));geo.setIndex(new THREE.BufferAttribute(TRI,1));
  const skin=new THREE.MeshStandardMaterial({color:'#dba884',roughness:.62,transparent:true});
  skin.onBeforeCompile=s=>{s.vertexShader='attribute vec3 nail;varying vec3 vN2;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvN2=nail;');
    s.fragmentShader='varying vec3 vN2;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float nd=pow(abs(vN2.x),3.)+pow(abs(vN2.z),3.);float nm=(1.-smoothstep(.86,1.,nd))*smoothstep(1.2,2.,vN2.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.62,.52),nm*.85);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.88,.82),nm*smoothstep(-.62,-.72,vN2.z)*.8);
      diffuseColor.rgb*=1.-.28*smoothstep(1.2,2.,vN2.y)*smoothstep(.8,.96,nd)*(1.-smoothstep(1.0,1.22,nd));`)};
  const hand=new THREE.Mesh(geo,skin),pre=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({colorWrite:false,transparent:true}));hand.castShadow=hand.receiveShadow=true;hand.renderOrder=3;pre.renderOrder=2;hand.frustumCulled=pre.frustumCulled=false;turn.add(pre,hand);
  const cuff=new THREE.Mesh(new THREE.CylinderGeometry(.0335,.043,.13,48,1),new THREE.MeshStandardMaterial({color:'#00274c',roughness:.8,transparent:true}));cuff.scale.z=.76;cuff.castShadow=true;turn.add(cuff);
  const ring=new THREE.Group();{const n=44,g=new THREE.BoxGeometry(.0011,.0032,.0006),m=new THREE.MeshBasicMaterial({color:'#0a63c9'}),r=new THREE.InstancedMesh(g,m,n),x=M4();for(let i=0;i<n;i++){const a=i/n*2*Math.PI;x.makeRotationX(a);x.setPosition(V(0,Math.sin(-a)*-1,0).set(0,-Math.sin(a),Math.cos(a)).multiplyScalar(R*1.012));r.setMatrixAt(i,x)}ring.add(r)}turn.add(ring);
  const rod=new THREE.Mesh(new THREE.CylinderGeometry(.0012,.0012,2*R,12),new THREE.MeshBasicMaterial({color:'#0a63c9',transparent:true,depthTest:false}));rod.renderOrder=6;turn.add(rod);
  // Which way it spins: an axle and two curved arrows.
  const spin=new THREE.Group();{const m=new THREE.MeshBasicMaterial({color:'#0a63c9'}),ax=new THREE.Mesh(new THREE.CylinderGeometry(.0011,.0011,R*2.7,12),new THREE.MeshBasicMaterial({color:'#00274c'}));ax.rotation.z=Math.PI/2;spin.add(ax);for(const s of[-1,1]){const k=.0165,rr=Math.sqrt(R*R-k*k)*1.09,c=new THREE.CatmullRomCurve3([...Array(20)].map((_,i)=>{const a=rad(-20+i/19*125);return V(s*k,Math.cos(a)*rr,Math.sin(a)*rr)})),b=new THREE.Mesh(new THREE.TubeGeometry(c,40,.0014,10),m),h=new THREE.Mesh(new THREE.ConeGeometry(.0046,.011,20),m),e=rad(108);h.position.set(s*k,Math.cos(e)*rr,Math.sin(e)*rr);h.quaternion.setFromUnitVectors(V(0,1,0),V(0,-Math.sin(e),Math.cos(e)));spin.add(b,h)}}root.add(spin);
  // Flat sheet through the palm: a wall to the plate on a fastball, a blade on a karate chop.
  const pg=new THREE.PlaneGeometry(.125,.2);pg.translate(0,-.025,-.03);const panel=new THREE.Mesh(pg,new THREE.MeshBasicMaterial({color:'#ffcb05',transparent:true,side:THREE.DoubleSide,depthWrite:false})),edge=new THREE.LineSegments(new THREE.EdgesGeometry(pg),new THREE.LineBasicMaterial({color:'#b98e00',transparent:true}));panel.renderOrder=5;panel.add(edge);root.add(panel);
  const plate=new THREE.Group();{const s=new THREE.Shape(),k=.026;s.moveTo(-k,-k);s.lineTo(k,-k);s.lineTo(k,0);s.lineTo(0,k);s.lineTo(-k,0);const m=new THREE.Mesh(new THREE.ShapeGeometry(s),new THREE.MeshBasicMaterial({color:'#fff',transparent:true,side:THREE.DoubleSide})),l=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(s.getPoints()),new THREE.LineBasicMaterial({color:'#00274c',transparent:true}));plate.add(m,l);plate.rotation.x=Math.PI/2;plate.position.set(0,-.075,.16)}root.add(plate);
  const arrow=new THREE.Group();{const m=new THREE.MeshBasicMaterial({color:'#0a63c9'}),b=new THREE.Mesh(new THREE.CylinderGeometry(.0022,.0022,.034,16),m),h=new THREE.Mesh(new THREE.ConeGeometry(.007,.014,24),m);b.rotation.x=h.rotation.x=Math.PI/2;b.position.z=R+.03;h.position.z=R+.053;arrow.add(b,h)}root.add(arrow);
  let bl,spots=[],pitch,p,was,ang=0,lefty=false,W,axis=V(-1,0,0),rate=2.4,facing=new THREE.Quaternion(),gapText='',raf=0;const tags={};for(const k of['Middle','Index','Ring','Pinky','Thumb','To the plate','Palm']){const s=document.createElement('span');s.className=k==='Palm'?'grip-tag palm':'grip-tag';s.textContent=k;el.append(s);tags[k]=s}
  // State that the steps change: open = how far fingers, thumb and the other two are off the ball (0 is the grip).
  const now={f:0,i:0,t:0,r:0,ball:1,gap:0,spin:0,roll:0,up:0,pan:0,ay:0,see:1,az:0,tilt:10,yaw:0,half:0,spot:0,arrow:0,tag:0,dist:1,out:0,mix:1,y:-.022,z:-.006};let goal={...now},last=0,dirty=true,seen=true,drag=null,az0=0,tl0=0;
  const openPose=()=>{const q=p.map((v,n)=>was[n]+(v-was[n])*now.mix),a=now.f,b=now.t,c=now.r;for(const f of[0,1]){const k=12+4*f,z=Math.max(a,f?0:now.i);q[k]-=z*.42;q[k+2]-=z*.3;q[k+3]-=z*.15}q[6]-=b*.35;q[9]-=b*.3;q[11]-=b*.25;for(const f of[2,3]){const k=12+4*f;q[k]-=c*.25;q[k+2]-=c*.3}return q};
  let key0='';const fore=V(0,1,0);
  const pose=()=>{const k=[now.f,now.i,now.t,now.r,now.mix,pitch].map(x=>x.toFixed?x.toFixed(3):x).join();if(k===key0)return;key0=k;W=fk(openPose());const B=toBall(p.map((v,n)=>was[n]+(v-was[n])*now.mix)),S=W.map((m,i)=>B.clone().multiply(m).multiply(INV[i]).elements),a=geo.attributes.position.array;
    for(let i=0;i<NV;i++){const x=P0[i*3],y=P0[i*3+1],z=P0[i*3+2];let X=0,Y=0,Z=0;for(let j=0;j<4;j++){const w=JW[i*4+j];if(w<1e-4)continue;const e=S[JI[i*4+j]];X+=w*(e[0]*x+e[4]*y+e[8]*z+e[12]);Y+=w*(e[1]*x+e[5]*y+e[9]*z+e[13]);Z+=w*(e[2]*x+e[6]*y+e[10]*z+e[14])}{const q=Math.sqrt(X*X+Y*Y+Z*Z);if(q<R+.007){const s=(R+.00004+Math.max(0,(q-R-.0026)*.007/.0044))/q;X*=s;Y*=s;Z*=s}} // skin gives where the ball presses in
      a[i*3]=X;a[i*3+1]=Y;a[i*3+2]=Z}
    geo.attributes.position.needsUpdate=true;geo.computeVertexNormals();
    const w=B.clone().multiply(W[0]),c=V(0,0,0).setFromMatrixPosition(w),d=V(0,0,1).transformDirection(w);cuff.position.copy(c).addScaledVector(d,.08);fore.copy(d).negate();const ax=V(0,1,0).transformDirection(w),yy=d.clone().negate(),xx=yy.clone().cross(ax).normalize();cuff.quaternion.setFromRotationMatrix(M4().makeBasis(xx,yy,ax.clone()));
    W=W.map(m=>B.clone().multiply(m))};
  const draw=()=>{pose();skin.opacity=now.see;cuff.material.opacity=now.see;cuff.castShadow=now.see>.6;hand.castShadow=now.see>.6;hand.visible=pre.visible=cuff.visible=now.see>.02;turn.quaternion.setFromAxisAngle(V(0,1,0),rad(now.yaw));if(now.up>.001)turn.quaternion.multiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(fore,V(0,1,0)),now.up));
    panel.visible=plate.visible=now.pan>.02;panel.material.opacity=.42*now.pan;edge.material.opacity=now.pan;plate.children.forEach(m=>{m.material.opacity=now.pan});panel.rotation.y=rad(now.yaw);spin.visible=now.spin>.5;if(spin.visible){turn.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis,ang));spin.quaternion.copy(facing);spin.visible=rate>0}bl.children.forEach(m=>{m.material.transparent=true;m.material.opacity=now.ball;m.material.depthWrite=now.ball>.9});rod.visible=now.ball<.95&&now.ball>.05;rod.material.opacity=1-now.ball;root.scale.x=lefty?-1:1;ring.visible=now.half>.5;spots.forEach(s=>{s.visible=now.spot>.02;s.material.opacity=.92*now.spot});arrow.visible=now.arrow>.5;arrow.position.set(0,now.ay,now.out);
    const a=rad(now.az+az0)*(lefty&&!drag?1:1),b=rad(Math.max(-85,Math.min(85,now.tilt+tl0))),d=.47*now.dist*Math.max(1,.98/cam.aspect),T=V(0,now.y,now.z);cam.position.set(d*Math.sin(a)*Math.cos(b),d*Math.sin(b),d*Math.cos(a)*Math.cos(b)).add(T);cam.lookAt(T);
    key.position.copy(cam.position).sub(T).normalize().multiplyScalar(.5).add(V(Math.cos(a)*-.2,.3,Math.sin(a)*.2));key.target.position.set(0,-.01,0);re.render(sc,cam);
    root.updateMatrixWorld();const w=el.clientWidth,h=el.clientHeight,C=D.pitches[pitch].contact;
    const put=(k,v,on)=>{const s=tags[k];s.style.opacity=on;if(on<.02)return;v.project(cam);s.style.transform=`translate(-50%,-50%) translate(${(v.x/2+.5)*w}px,${(-v.y/2+.5)*h}px)`};
    for(const[k,n,q]of[['Middle','middle',[-.25,1.05,0]],['Index','index',[.75,.8,0]],['Ring','ring',[-.9,.7,0]],['Pinky','pinky',[-1,.3,0]],['Thumb','thumb',[.55,-.5,.3]]]){if(!C[n]){tags[k].style.opacity=0;continue}const c=V(...C[n]);const at=turn.localToWorld(c.clone().multiplyScalar(R*1.1).add(V(...q).multiplyScalar(.024))),face=turn.localToWorld(c.clone()).dot(cam.position)>.06?1:0;put(k,at,now.tag*face)}
    const wb=turn.localToWorld(V(...D.pitches[pitch].web).multiplyScalar(R*1.05));tags.Palm.textContent=gapText;put('Palm',wb,gapText?now.gap:0);put('To the plate',root.localToWorld(V(0,-.011+now.ay,R+.04+now.out)),now.arrow>.5?1:0)};
  const tick=n=>{const dt=Math.min(.05,(n-last)/1000);last=n;let mv=false;for(const k in goal){const e=goal[k]-now[k];if(Math.abs(e)>1e-3){now[k]+=e*(1-Math.exp(-dt*(k==='az'||k==='tilt'||k==='yaw'?3:5.5)));mv=true}else now[k]=goal[k]}if(now.spin>.5&&!still&&rate){ang+=dt*rate;mv=true}if(seen&&(mv||dirty)){dirty=false;draw()}raf=requestAnimationFrame(tick)};
  const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const api={pitch(k){was=p||D.pitches[k].p;pitch=k;p=D.pitches[k].p;now.mix=0;goal.mix=1;if(bl)turn.remove(bl);spots.forEach(s=>turn.remove(s));bl=ball(k);turn.add(bl);const c=D.pitches[k].contact;spots=Object.keys(c).map(n=>disc(c[n],.0062,'#ffcb05'));spots.forEach(s=>turn.add(s));const m=V(...c.middle),nx=m.clone().cross(V(0,0,1)).normalize(),yy=m.clone().addScaledVector(nx,-m.dot(nx)).normalize();ring.quaternion.setFromRotationMatrix(M4().makeBasis(nx,yy,nx.clone().cross(yy)));rod.quaternion.setFromUnitVectors(V(0,1,0),m);key0='';dirty=true},
    go(g,snap){goal={...goal,...g};az0=tl0=0;if(lefty){goal.az=-goal.az}if(snap){Object.assign(now,goal);ang=0};dirty=true},left(v){if(v!==lefty){lefty=v;goal.az=-goal.az;now.az=-now.az;az0=0}dirty=true},gapLabel(t){gapText=t;dirty=true},
    /** Which way it turns. clock: where the spin pushes the ball, seen from the mound by a right-hander. side: how much of it is like a football (0 to 1). */
    spin(clock,side,slow){const a=rad(clock*30),t=Math.sqrt(1-side*side),h=clock>=12?clock-12:clock;axis=V(-Math.sin(a)*t,-Math.cos(a)*t,(h>.9&&h<6?-1:1)*side).normalize();rate=slow;
      // Turn the two arrows around the axle until they face the viewer, a little from above.
      const u=V(.74,.68,-.58);u.addScaledVector(axis,-u.dot(axis)).normalize();const w=axis.clone().cross(u),c=Math.cos(rad(44)),s=Math.sin(rad(44)),y=u.clone().multiplyScalar(c).addScaledVector(w,-s);facing.setFromRotationMatrix(M4().makeBasis(axis,y,axis.clone().cross(y)));dirty=true},
    destroy(){cancelAnimationFrame(raf);ro.disconnect();io.disconnect();sc.traverse(m=>{m.geometry&&m.geometry.dispose();m.material&&m.material.dispose()});re.dispose();re.forceContextLoss();el.replaceChildren()},
    label(t){re.domElement.setAttribute('aria-label',t)}};
  const size=()=>{const w=el.clientWidth,h=el.clientHeight;re.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();if(pitch)draw()};const ro=new ResizeObserver(size);ro.observe(el);const io=new IntersectionObserver(x=>{seen=x[x.length-1].isIntersecting;dirty=true});io.observe(el);
  el.onpointerdown=e=>{drag=[e.clientX,e.clientY];el.setPointerCapture(e.pointerId);o.onDrag&&o.onDrag()};el.onpointermove=e=>{if(!drag)return;az0-=(e.clientX-drag[0])*.55;if(e.pointerType==='mouse')tl0+=(e.clientY-drag[1])*.4;drag=[e.clientX,e.clientY];dirty=true};el.onpointerup=el.onpointercancel=()=>{drag=null};
  api.pitch(o.pitch);raf=requestAnimationFrame(tick);return api}
