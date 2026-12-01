import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SIZE=10;
const SHIPS=[{name:'Carrier',size:5},{name:'Battleship',size:4},{name:'Cruiser',size:3},{name:'Submarine',size:3},{name:'Destroyer',size:2}];
const state={phase:'setup',player:0,setupPlayer:0,horizontal:true,shipIndex:0,players:[makePlayer(),makePlayer()],hover:null,lastAction:null};
function makePlayer(){return {ships:[],shots:Array.from({length:SIZE},()=>Array(SIZE).fill(null))}}

const canvas=document.querySelector('#board');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();scene.background=new THREE.Color(0xdff6ff);scene.fog=new THREE.Fog(0xdff6ff,18,38);
const camera=new THREE.PerspectiveCamera(38,1,.1,100);camera.position.set(11,13,15);
const controls=new OrbitControls(camera,canvas);controls.enablePan=false;controls.minDistance=12;controls.maxDistance=25;controls.maxPolarAngle=Math.PI*.48;
scene.add(new THREE.HemisphereLight(0xffffff,0x317a92,2));
const sun=new THREE.DirectionalLight(0xfff2cf,2);sun.position.set(8,15,8);sun.castShadow=true;scene.add(sun);

const boardGroup=new THREE.Group();scene.add(boardGroup);
const cells=[];
const geo=new THREE.BoxGeometry(.86,.12,.86);
for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++){
 const mat=new THREE.MeshStandardMaterial({color:0x77c7df,roughness:.55});
 const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x-4.5,.05,z-4.5);mesh.userData={x,z};mesh.receiveShadow=true;mesh.castShadow=true;boardGroup.add(mesh);cells.push(mesh);
}
const frame=new THREE.Mesh(new THREE.BoxGeometry(10.4,.25,10.4),new THREE.MeshStandardMaterial({color:0x356b82,roughness:.7}));frame.position.y=-.12;frame.receiveShadow=true;boardGroup.add(frame);

function labelText(text){const c=document.createElement('canvas');c.width=128;c.height=128;const g=c.getContext('2d');g.fillStyle='#31566b';g.font='bold 54px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(text,64,64);const t=new THREE.CanvasTexture(c);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true}));s.scale.set(.55,.55,.55);return s}
for(let i=0;i<SIZE;i++){const a=labelText(i+1);a.position.set(i-4.5,.7,-5.35);scene.add(a);const b=labelText(String.fromCharCode(65+i));b.position.set(-5.35,.7,i-4.5);scene.add(b)}

const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
canvas.addEventListener('pointermove',e=>{const r=canvas.getBoundingRect();pointer.x=((e.clientX-r.left)/r.width)*2-1;pointer.y=-((e.clientY-r.top)/r.height)*2+1;raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(cells,false)[0];state.hover=hit?hit.object.userData:null;updatePreview()});
canvas.addEventListener('pointerleave',()=>{state.hover=null;updatePreview()});
canvas.addEventListener('click',()=>{if(!state.hover)return;if(state.phase==='setup')placeShip(state.hover.x,state.hover.z);else if(state.phase==='game')fire(state.hover.x,state.hover.z)});

function resetPreview(){for(const c of cells)c.material.color.set(c.userData.hit?'#ef596f':c.userData.miss?'#cde7f0':'#77c7df')}
function updatePreview(){resetPreview();if(state.phase!=='setup'||!state.hover)return;const ship=SHIPS[state.shipIndex];const ok=canPlace(state.setupPlayer,state.hover.x,state.hover.z,ship.size,state.horizontal);for(let i=0;i<ship.size;i++){const x=state.hover.x+(state.horizontal?i:0),z=state.hover.z+(state.horizontal?0:i);const c=cells[z*SIZE+x];if(c)c.material.color.set(ok?'#ffd166':'#ef596f')}}

function canPlace(player,x,z,size,horizontal){if(horizontal&&x+size>SIZE||!horizontal&&z+size>SIZE)return false;const occupied=state.players[player].ships;for(let i=0;i<size;i++){const px=x+(horizontal?i:0),pz=z+(horizontal?0:i);if(occupied.some(s=>s.cells.some(c=>c.x===px&&c.z===pz)))return false}return true}
function placeShip(x,z){const ship=SHIPS[state.shipIndex];if(!canPlace(state.setupPlayer,x,z,ship.size,state.horizontal)){toast('That ship will not fit there');return}const cellsUsed=[];for(let i=0;i<ship.size;i++)cellsUsed.push({x:x+(state.horizontal?i:0),z:z+(state.horizontal?0:i)});state.players[state.setupPlayer].ships.push({...ship,cells:cellsUsed,hits:0});drawShips(state.setupPlayer);state.shipIndex++;renderShipList();if(state.shipIndex===SHIPS.length)document.querySelector('#readyBtn').disabled=false;else document.querySelector('#setupMessage').textContent=`Now place the ${SHIPS[state.shipIndex].name} (${SHIPS[state.shipIndex].size} squares)`}

function drawShips(player){clearShips();if(state.phase==='setup'&&player===state.setupPlayer||state.phase==='game'&&player===state.player){for(const s of state.players[player].ships){const first=s.cells[0],last=s.cells[s.cells.length-1];const horizontal=s.cells.length>1&&s.cells[0].z===s.cells[1].z;const len=s.cells.length;const shipMesh=new THREE.Mesh(new THREE.BoxGeometry(horizontal?len-.15:.72,.48,horizontal?.72:len-.15),new THREE.MeshStandardMaterial({color:0x3d6677,roughness:.55}));shipMesh.position.set((first.x+last.x)/2-4.5,.38,(first.z+last.z)/2-4.5);shipMesh.castShadow=true;boardGroup.add(shipMesh)}}}
let shipObjects=[];
function clearShips(){for(const o of shipObjects)boardGroup.remove(o);shipObjects=[]}

function renderShipList(){const list=document.querySelector('#shipList');list.innerHTML='';SHIPS.forEach((s,i)=>{const el=document.createElement('div');el.className='ship-chip'+(i<state.shipIndex?' done':i===state.shipIndex?' active':'');el.textContent=`${i<state.shipIndex?'✓ ':''}${s.name} · ${s.size}`;list.appendChild(el)});document.querySelector('#setupProgress').style.setProperty('--progress',`${((state.shipIndex+1)/SHIPS.length)*100}%`)}

function fire(x,z){const target=1-state.player,shots=state.players[state.player].shots;if(shots[z][x]){toast('You already fired here');return}let hit=false,sunk=null;for(const ship of state.players[target].ships){const c=ship.cells.find(c=>c.x===x&&c.z===z);if(c){hit=true;ship.hits++;if(ship.hits===ship.cells.length)sunk=ship;break}}shots[z][x]=hit?'hit':'miss';showShot(x,z,hit);const name=hit?(sunk?`Hit — ${sunk.name} sunk!`:'Direct hit!'):'Splash — miss';toast(name);if(state.players[target].ships.every(s=>s.hits===s.cells.length)){setTimeout(endGame,700);return}setTimeout(()=>{showPass(target)},900)}
function showShot(x,z,hit){const c=cells[z*SIZE+x];c.userData.hit=hit;c.userData.miss=!hit;c.material.color.set(hit?'#ef596f':'#cde7f0');const mesh=new THREE.Mesh(new THREE.SphereGeometry(hit?.34:.28,20,20),new THREE.MeshStandardMaterial({color:hit?'#7f1d31':'#1783b5',emissive:hit?'#8f2237':'#06394f'}));mesh.position.set(x-4.5,hit?.48:.38,z-4.5);boardGroup.add(mesh);shipObjects.push(mesh)}

function showPass(player){state.phase='pass';document.querySelector('#gamePanel').classList.add('hidden');document.querySelector('#passPanel').classList.remove('hidden');document.querySelector('#passTitle').textContent=`Pass to Captain ${player+1}`;document.querySelector('#passMessage').textContent=`Captain ${state.player+1}, look away!`;state.pendingPlayer=player;clearShips();resetBoardShots()}
function resetBoardShots(){for(const c of cells){c.userData.hit=false;c.userData.miss=false;c.material.color.set('#77c7df')}}

document.querySelector('#rotateBtn').addEventListener('click',()=>{state.horizontal=!state.horizontal;document.querySelector('#direction').textContent=state.horizontal?'Horizontal':'Vertical';updatePreview()});
document.querySelector('#readyBtn').addEventListener('click',()=>{state.phase='pass';document.querySelector('#setupPanel').classList.add('hidden');document.querySelector('#passPanel').classList.remove('hidden');document.querySelector('#passTitle').textContent=state.setupPlayer===0?'Pass to Captain 2':'Pass to Captain 2';document.querySelector('#passMessage').textContent=state.setupPlayer===0?'Captain 1, keep your ships secret.':'Captain 2, look away!';state.pendingPlayer=state.setupPlayer===0?1:0;clearShips();resetPreview()});
document.querySelector('#passBtn').addEventListener('click',()=>{document.querySelector('#passPanel').classList.add('hidden');if(state.phase==='pass'&&state.pendingPlayer!==undefined&&state.pendingPlayer===1&&state.setupPlayer===1&&state.setupPlayer===state.pendingPlayer){startBattle();return}if(state.phase==='pass'&&state.pendingPlayer===1&&state.setupPlayer===0){state.setupPlayer=1;state.shipIndex=0;state.phase='setup';document.querySelector('#setupPanel').classList.remove('hidden');document.querySelector('#setupTitle').textContent='Captain 2, place your ships';document.querySelector('#setupMessage').textContent='Choose a spot on the sea. Ships cannot overlap.';document.querySelector('#readyBtn').disabled=true;renderShipList();resetPreview();return}state.phase='game';state.player=state.pendingPlayer;document.querySelector('#gamePanel').classList.remove('hidden');document.querySelector('#turnBanner').textContent=`Captain ${state.player+1}'s turn`;document.querySelector('#gameMessage').textContent='Choose a square to fire';clearShips();resetBoardShots();drawShotsOnly();drawShips(state.player===0?1:0)});

function drawShotsOnly(){clearShips();const opponent=1-state.player;const shots=state.players[state.player].shots;for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++)if(shots[z][x])showShot(x,z,shots[z][x]==='hit')}
function startBattle(){state.phase='game';state.player=0;document.querySelector('#passPanel').classList.add('hidden');document.querySelector('#gamePanel').classList.remove('hidden');document.querySelector('#turnBanner').textContent="Captain 1's turn";document.querySelector('#gameMessage').textContent='Choose a square to fire';clearShips();resetBoardShots();drawShotsOnly()}
function endGame(){state.phase='end';document.querySelector('#gamePanel').classList.add('hidden');document.querySelector('#endPanel').classList.remove('hidden');document.querySelector('#winnerTitle').textContent=`Captain ${state.player+1} wins!`}
document.querySelector('#restartBtn').addEventListener('click',()=>location.reload());
document.querySelector('#helpBtn').addEventListener('dialog',()=>{});document.querySelector('#helpBtn').addEventListener('click',()=>document.querySelector('#helpDialog').showModal());

function toast(message){const t=document.querySelector('#toast');t.textContent=message;t.classList.remove('hidden');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.add('hidden'),1800)}
function resize(){const r=document.querySelector('#boardWrap').getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix()}window.addEventListener('resize',resize);resize();renderShipList();
function animate(){requestAnimationFrame(animate);controls.update();renderer.render(scene,camera)}animate();
