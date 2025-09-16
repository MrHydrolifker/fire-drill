import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const scene = new THREE.Scene();

// XR camera is handled by renderer.xr
const camera = new THREE.PerspectiveCamera(70, window.innerWidth/window.innerHeight, 0.01, 20);

const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.setPixelRatio(window.devicePixelRatio);
document.body.appendChild(renderer.domElement);

const light = new THREE.HemisphereLight(0xffffff, 0xbbbbff, 1);
scene.add(light);

const loader = new GLTFLoader();
const mixers = [];
const clock = new THREE.Clock();

let fireplace, extinguisher;
let fireplacePlaced=false, extinguisherPlaced=false, holding=false;
let waterParticles;

const waterGeom = new THREE.BufferGeometry();
const waterPos = new Float32Array(200*3);
waterGeom.setAttribute('position', new THREE.BufferAttribute(waterPos,3));
const waterMat = new THREE.PointsMaterial({color:0x00aaff, size:0.05});
waterParticles = new THREE.Points(waterGeom, waterMat);
waterParticles.visible=false;
scene.add(waterParticles);

// --- Load models ahead of AR session ---
loader.load('/fireplace_01.glb', gltf=>{
  fireplace = gltf.scene;
  fireplace.scale.set(0.7,0.7,0.7);
  if(gltf.animations.length){
    const mixer = new THREE.AnimationMixer(fireplace);
    gltf.animations.forEach(c=>mixer.clipAction(c).play());
    mixers.push(mixer);
  }
});
loader.load('/fire_extinguisher.glb', gltf=>{
  extinguisher = gltf.scene;
  extinguisher.scale.set(0.5,0.5,0.5);
  if(gltf.animations.length){
    const mixer = new THREE.AnimationMixer(extinguisher);
    gltf.animations.forEach(c=>mixer.clipAction(c).play());
    mixers.push(mixer);
  }
});

// --- Buttons ---
const btnStartAR = document.getElementById('btnStartAR');
const pickBtn = document.getElementById('pickButton');
const sprayBtn = document.getElementById('sprayButton');

btnStartAR.style.display='block';
pickBtn.style.display='none';
sprayBtn.style.display='none';

btnStartAR.addEventListener('click', async ()=>{
  if(!navigator.xr){ alert('WebXR not supported!'); return; }

  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures:['hit-test','local-floor'],
    optionalFeatures:['dom-overlay'],
    domOverlay:{root: document.body}
  });

  renderer.xr.setSession(session);

  const refSpace = await session.requestReferenceSpace('local-floor');
  const viewerSpace = await session.requestReferenceSpace('viewer');
  const hitTestSource = await session.requestHitTestSource({space:viewerSpace});

  btnStartAR.style.display='none';

  // --- Place Fireplace at fixed distance 2m ahead
  fireplace.position.set(0,0,-2);
  scene.add(fireplace);
  fireplacePlaced = true;

  // --- Place Extinguisher 3m to right
  extinguisher.position.set(3,0,-1);
  scene.add(extinguisher);
  extinguisherPlaced = true;

  // Pick up extinguisher
  pickBtn.addEventListener('click', ()=>{
    holding=true;
    pickBtn.style.display='none';
    sprayBtn.style.display='block';
  });

  // Spray water
  sprayBtn.addEventListener('click', ()=>{
    if(holding){
      waterParticles.visible=true;
      waterParticles.position.copy(extinguisher.position).add(new THREE.Vector3(0,0,-0.5));
    }
  });

  // --- XR Animate Loop ---
  renderer.setAnimationLoop((time,frame)=>{
    const delta = clock.getDelta();
    mixers.forEach(m=>m.update(delta));

    if(fireplacePlaced && extinguisherPlaced && extinguisher){
      const camPos = new THREE.Vector3();
      renderer.xr.getCamera(camera).getWorldPosition(camPos);
      const dist = camPos.distanceTo(extinguisher.position);

      if(!holding && dist<1.5) pickBtn.style.display='block';
      else if(!holding) pickBtn.style.display='none';

      if(holding){
        const camF = new THREE.Vector3(0, -0.3, -0.7).applyQuaternion(camera.quaternion);
        extinguisher.position.copy(camPos).add(camF);
        extinguisher.rotation.copy(camera.rotation);
      }
    }

    if(waterParticles.visible && fireplace){
      waterParticles.position.z -= 0.05;
      if(waterParticles.position.distanceTo(fireplace.position)<0.7){
        waterParticles.visible=false;
        sprayBtn.style.display='none';
        holding=false;
        console.log('Fire extinguished!');
      }
    }

    renderer.render(scene,camera);
  });
});

window.addEventListener('resize',()=>{
  camera.aspect=window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth,window.innerHeight);
});
