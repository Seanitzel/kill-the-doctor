import {nigerianCaption} from './country-voices.js';
import {inStairwell,syncStairFloors} from './stairs.js';
import {patientPages} from './hospital-announcements.js';
import {NearestSamples} from './nearest-samples.js';
import {SteadyLighting} from './steady-lighting.js';
import {motionLighting,powerOutages} from './story-missions.js';
import {culturalAttire} from './cultural-attire.js';
import {storyVoiceMode} from './story-voice-policy.js';
import {CrowdIndex} from './crowd-index.js';
import {collidersInBounds,nearbyColliders} from './collider-grid.js';
import {createInterior,localizeSigns} from './hospital-interiors.js';
import {DEFAULT_HOSPITAL} from './international.js';
import {mixingYaw} from './office-mixing.js';
import {MobileSmoothing} from './mobile-smoothing.js';
import {renderPixelRatio,adaptRenderScale} from './render-quality.js';
import {framePhase,poseElapsed} from './frame-pacing.js';
import {CoverSystem} from './cover-system.js';
import {CombatDamage} from './combat-damage.js';
import {bodyHit} from './hit-regions.js';
import {injurySpeed,injuryLabel} from './injury.js';
import {beginStairs,advanceStairs} from './stairs.js';
import {EscapeThreats} from './escape-threats.js';
import {INSTRUMENTS} from './china-rules.js';
import {itchStrength} from './skin-irritation.js';
import {SeatMotion} from './seat-motion.js';
import {TargetThreat} from './target-threat.js';
import {TargetOfficeInteraction} from './target-office.js';
import {SecurityResponse} from './security-response.js';
import {evidenceRoom,evidenceLabel} from './campaign-locations.js';
import {announcementCaption} from './announcement-caption.js';
import {securityCount,complicityFor} from './security-rules.js';
import {beginBodyFall,updateBodyFall} from './body-pose.js';
import {EmergencyArrivals} from './emergency-arrivals.js';
import {updateEveningWeather,eveningColor,storySkyColor} from './evening-weather.js';
import{trimMirrorMemory}from'./mirrors.js';
import {disguiseProps} from './infiltration-props.js';
import {WaitBreak} from './wait-break.js';
import {canTakeBreak,isOutsideHospital} from './phone-playlist.js';
import {updateNightSky} from './night-sky.js';
import {setLiftOpening,liftAutoClose} from './lift-doors.js';
import {updateEntrance} from './entrance.js';
import {countryPerson} from './population.js';
import {disposeHospital} from './hospital-disposal.js';
import {PatientDetails} from './patient-details.js';
import {HospitalExtras} from './hospital-extras.js';
import {crowdStep,queueAtDoor,evacuationStep,staffAvoidsPlayer,stepAsideForPlayer} from './crowd.js';
import {CovertAssignments} from './covert.js';
import {AntidoteStations} from './antidotes.js';
import {PATIENT_PAGE_LINES} from './dialogue-v25.js';
import {makeNavigation,nearestSpawnPoint,segmentBox} from './navigation.js';
import {segmentDoor3D,bodyPenetration,circleOverlapsDoor,obstacleBounds,circleOverlaps,cameraFraction,segmentHit3D,blocksBody,interactionScore,STRUCTURE_CLEARANCE} from './collision.js';
import * as THREE from 'three';
import { makeLayout, TILE, world, tileAt, key, findPath, hospitalHasLift, edgeKey, ALL_FLOORS as FLOORS, FLOOR_THEMES, missionFloorIds, publicFloorIds } from './layout.js';
import {profileFor,weaponInfo,maskProtects,gasBlocked,hasMask,mayHitStaff,seesDrawnWeapon,STAFF_BONUS} from './loadout.js';
import {MissionSystems,securityAlert} from './systems.js';
import {weaponModel,playerAccessories} from './gear.js';
import { STAFF } from './mission.js';
import { hospitalMaterials, makeHuman, makePlayer, loadCharacters, disposeCharacterAssets, releasePrimitiveBuffers, mesh, material, renderPortrait } from './assets.js';
import { buildHospital } from './hospital.js';
import { HospitalLife } from './atmosphere.js';
import { exposureDuration, recoveryStrength } from './life-rules.js';
import { createTouchInput } from '../mobile/input.js';
import { touchDevice } from '../mobile/platform.js';
import { HospitalAudio } from './audio.js';
import {cameraZoom} from '../mobile/look-gesture.js';
import {AssignmentObjectives} from './objectives.js';
import {HospitalVisitors} from './visitors.js';
import {HospitalIncidents} from './incidents.js';
import { advanceSprint } from './movement.js';
import {disposeObjectResources,hiddenFloorResources,releaseHiddenFloorGraphics} from './resources.js';
import {drawFirstGameplayFrame,prepareGameplayGraphics,warmStairLanding} from './gameplay-graphics.js';
import {checkStartupContext,GraphicsStartupError,StartTask,canceledStart,yieldToBrowser} from './startup.js';
const UP = new THREE.Vector3(0, 1, 0), DOWN=new THREE.Vector3(0,-1,0);
const clamp = THREE.MathUtils.clamp;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function eventTarget(name, canvas) {
  switch (name) {
    case 'mousedown':
    case 'contextmenu':
    case 'webglcontextlost':
    case 'webglcontextrestored':
      return canvas;
    case 'visibilitychange':
    case 'pointerlockchange':
      return document;
    default:
      return window;
  }
}

export class GameEngine {
  constructor(container, settings, hooks = {}, {compatibility=false,audioOutput}={}) {
    this.compatibility=compatibility;
    this.disposed=false;this.startGeneration=0;this.pauseRevision=0;this.lastFrameAt=-Infinity;this.viewFrustum=new THREE.Frustum();this.viewMatrix=new THREE.Matrix4();this.npcSphere=new THREE.Sphere(new THREE.Vector3(),1.8);this.lightDirection=new THREE.Vector3();this.cameraRevision='northline-v2';this.mobile=touchDevice();this.touchInput=createTouchInput();this.inputEvents={move:0,look:0,shot:0};this.performance={frames:0,fps:0,last:performance.now()};
    this.container = container; this.settings = settings; this.hooks = hooks; this.keys = new Set(); this.paused = true; this.mission = null;
    this.contactGrip=new THREE.Vector3();this.cameraZoom=1;this.floor = 0; this.yaw = Math.PI; this.pitch = -.04; this.flashlight = false; this.aiming = false; this.crouched = false;this.crouchWeight=0;
    this.ammo = 6; this.reserve = 30; this.reloading = 0; this.shotCooldown = 0; this.stamina = 100; this.impairment = 0; this.blackout = 0;
    this.playerPos = new THREE.Vector3(0, 0, 30); this.time = 0; this.hudClock = 0; this.menuTime = 0; this.npcs = [];this.crowdIndex=null; this.effects = [];
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#182c3b'); this.scene.fog = new THREE.FogExp2('#182c3b', .009);
    this.camera = new THREE.PerspectiveCamera(58, 1, .12, 90);
    this.renderSize = new THREE.Vector2();
    this.renderBudget={elapsed:0,frames:0,scale:1,fastWindows:0};
    this.hospitals=[];this.handlers={};
    try{
    this.renderer=this.createRenderer();this.smoothing=this.mobile&&!compatibility?new MobileSmoothing(this.renderer,{multisample:false}):null;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7)); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.16;
    this.renderer.domElement.setAttribute('aria-label', this.mobile ? '3D hospital game. Move with the joystick, drag to look, and tap USE to interact.' : '3D hospital game. Use WASD to move, E to interact, F for flashlight, and M for map.'); this.renderer.domElement.tabIndex = 0;
    container.appendChild(this.renderer.domElement);
    this.materials = hospitalMaterials();for(const m of Object.values(this.materials))if(m.map)m.map.anisotropy=Math.min(8,(this.renderer.capabilities?.getMaxAnisotropy?.()||1)); this.levels = [makeLayout(0)];
    const menuHospital=this.buildFloor(this.levels[0]);this.hospitals.push(menuHospital);this.scene.add(menuHospital.group);
    this.siteSignature='menu:default';this.menuCountry=DEFAULT_HOSPITAL;
    this.navLayouts=this.levels.map((layout,floor)=>makeNavigation(layout,this.hospitals[floor].colliders));
    this.ambient = new THREE.HemisphereLight('#dbe9f4', '#3e5264', 1.15); this.scene.add(this.ambient);
    this.localLights = Array.from({ length: this.mobile ? 3 : 6 }, () => { const light = new THREE.PointLight('#cfeaff', 10, 11, 1.5); this.scene.add(light); return light; });
    this.nearestFixtures = new NearestSamples(this.localLights.length);
    this.overhead = new THREE.SpotLight('#dcefff', 18, 14, Math.PI / 3, .7, 1.8); this.overhead.castShadow = true; this.overhead.shadow.mapSize.set(1024, 1024); this.overhead.shadow.bias = -.0002; this.overhead.shadow.normalBias = .035; this.scene.add(this.overhead); this.scene.add(this.overhead.target);
    this.rim = new THREE.PointLight('#98bed7', 3, 9, 1.8); this.scene.add(this.rim);
    this.flash = new THREE.SpotLight('#d9eeff', 50, 24, Math.PI / 7, .55, 1.5); this.flash.castShadow = true; this.flash.shadow.mapSize.set(1024, 1024); this.flash.shadow.bias = -.0004; this.flash.shadow.normalBias = .045; this.scene.add(this.flash); this.scene.add(this.flash.target); this.flash.visible=true;this.flash.intensity=0;this.flash.shadow.autoUpdate=false;this.flash.shadow.needsUpdate=true;
    this.beam = new THREE.Mesh(new THREE.ConeGeometry(1.6, 10, 24, 1, true), new THREE.MeshBasicMaterial({color:'#bfdcff',transparent:true,opacity:.025,depthWrite:false,side:THREE.DoubleSide})); this.scene.add(this.beam); this.beam.visible=false;
    this.audio = new HospitalAudio(settings,audioOutput);
    this.player = makeHuman({ gender: 'male', accent: '#263a4b' }, 'civilian'); this.scene.add(this.player.root); this.player.root.visible = false;
    this.weaponKind='pistol';this.weaponDrawn=false;this.weapon=weaponModel('pistol');this.player.root.add(this.weapon);this.weapon.visible=false;
    this.muzzle = new THREE.PointLight('#ddeaff', 0, 6); this.scene.add(this.muzzle);
    this.clock = new THREE.Clock(); this.ready = false; this.error = null;
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    window.visualViewport?.addEventListener('resize',this.handlers.resize);
    this.resize(); this.applySettings(settings);
    this.frame = this.frame.bind(this); this.renderer.setAnimationLoop(this.frame);
    this.ensureAssets().catch(()=>{});
    }catch(error){try{this.dispose();}catch{}throw error;}
  }
  createRenderer(){
    try{
      return new THREE.WebGLRenderer({antialias:!this.mobile&&!this.compatibility,powerPreference:this.mobile||this.compatibility?'default':'high-performance'});
    }catch(cause){
      throw new GraphicsStartupError('The browser could not start the 3D display. Please try again.',{cause});
    }
  }
  renderScene(){
    const hidden=[];
    if(this.stairViewSealed){
      // The opaque enclosure also hides the adjacent floor's characters and
      // props. Keep their simulation running while avoiding a new GPU draw at
      // each landing, including shadow draws of occluded actors.
      const visible=new Set([this.player.root,this.beam]);
      for(const id of this.stairViews.keys())visible.add(this.hospitals[id].stairwell);
      for(const n of this.npcs)if(n.floor===this.floor&&inStairwell(this.levels[this.floor],n.pos))visible.add(n.visual.root);
      for(const effect of this.effects)visible.add(effect.mesh);
      for(const object of this.scene.children){
        if(!object.visible||object.isLight||visible.has(object))continue;
        object.visible=false;
        hidden.push(object);
      }
    }
    try{
      if(this.smoothing)this.smoothing.render(this.renderer,this.scene,this.camera);
      else this.renderer.render(this.scene,this.camera);
    }finally{
      for(const object of hidden)object.visible=true;
    }
  }
  buildFloor(layout){return buildHospital(layout,this.materials);}
  ensureAssets(){
    if(this.assets)return Promise.resolve(this.assets);
    if(this.assetsPromise)return this.assetsPromise;
    const controller=new AbortController();this.assetsController=controller;
    const pending=loadCharacters({textureLimit:this.compatibility?256:this.mobile?512:1024,clothTextureLimit:this.compatibility?128:this.mobile?256:512,signal:controller.signal,onProgress:value=>{this.assetProgress=value;if(!this.disposed){this.hooks.assets?.(value);if(this.startTask)this.hooks.loading?.({...value,progress:value.progress*.35});}}}).then(assets=>{
      if(this.disposed){disposeCharacterAssets(assets,this.renderer);return null;}
      this.assets=assets;this.ready=true;this.error=null;this.hooks.ready?.();return assets;
    }).catch(error=>{if(!this.disposed){this.error=error;this.hooks.error?.(error);}throw error;}).finally(()=>{if(this.assetsPromise===pending)this.assetsPromise=null;if(this.assetsController===controller)this.assetsController=null;});
    this.assetsPromise=pending;return pending;
  }
  bindEvents() {
    this.handlers = {
      keydown: e => {
        if ((/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)&&!(e.target.tagName==='INPUT'&&e.target.type==='range'&&e.code==='KeyF'))||e.target.isContentEditable) return;
        const k = e.code;
        if(this.starting||this.contextLost||this.presentationOnly||!this.mission||this.mission.result||this.paused&&k!=='Escape'&&k!=='Space')return;
        if(['Space','Enter'].includes(k)&&e.target.closest?.('button,a,[role="button"]'))return;
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) e.preventDefault();
        if(this.instrumentView&&['KeyA','KeyB','KeyC','KeyD','KeyE','KeyF','KeyG','KeyH'].includes(k)){e.preventDefault();const tool=this.mission.china?.instruments[['KeyA','KeyB','KeyC','KeyD','KeyE','KeyF','KeyG','KeyH'].indexOf(k)];if(!e.repeat&&tool)this.objectives?.china?.chooseInstrument(tool.id);return;}
        if(((this.phoneOpen&&!this.phoneCollapsed)||this.instrumentView)&&k!=='Escape'&&k!=='Space')return;
        if (k === 'Escape' || k === 'Space') { this.keys.delete(k); if(!e.repeat)this.hooks.pause?.(); return; }
        if (!e.repeat) {
          if (!this.paused && this.mission) {
            if (k === 'KeyE') this.interact(); if (k === 'KeyF') this.toggleFlash(); if (k === 'KeyM' || k === 'Tab') { e.stopImmediatePropagation(); this.hooks.map?.(); }
            if (k === 'KeyJ') { e.stopImmediatePropagation(); this.hooks.journal?.(); } if (k === 'KeyR') this.reload(); if (k === 'KeyV') this.toggleAim(); if(k==='KeyG')this.toggleWeapon(); if(k==='KeyQ')this.switchWeapon(); if(k==='KeyB')this.toggleMask();if(k==='KeyH')this.toggleHide();if(k==='KeyP'){this.setPeek(true);if(this.cover)this.cover.keyDown=true;}
          }
        }
        if(!this.keys.has(k)&&['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown'].includes(k))this.moveInputAt=performance.now();
        this.keys.add(k);
      },
      keyup: e => this.keys.delete(e.code),
      blur: () => { this.keys.clear(); this.aiming = false; if (!this.phoneOpen&&!this.instrumentView&&this.mission && !this.paused && !this.mission.result) this.hooks.pause?.(); },
      resize: () => this.resize(),
      mousemove: e => {
        if (this.paused || (this.phoneOpen&&!this.phoneCollapsed) || this.instrumentView || !this.mission) return;
        if (document.pointerLockElement === this.renderer.domElement || this.dragging) {
          this.yaw -= e.movementX * .0023 * this.settings.sensitivity*(this.aiming?.55:1); this.pitch = clamp(this.pitch - e.movementY * .002*(this.aiming?.55:1), -.47, .7);
        }
      },
      pointerlockchange: () => this.hooks.lock?.(document.pointerLockElement === this.renderer.domElement),
      visibilitychange: () => this.handleVisibility(),
      webglcontextlost:event=>{
        event.preventDefault();
        this.contextLost=true;
        this.audio.pause(true);
        if(this.starting){
          this.startTask?.cancel(new GraphicsStartupError());
        }else if(this.mission&&!this.mission.result){
          this.keys.clear();this.resetTouch();
          this.aiming=false;this.dragging=false;
          this.hooks.graphics?.(true);
          this.hooks.notify?.({text:'Graphics interrupted · reconnecting…',kind:'warning'});
        }
      },
      webglcontextrestored:()=>{
        this.contextLost=false;
        this.lastFrameAt=-Infinity;
        this.clock?.getDelta();
        this.hooks.graphics?.(false);
        if(this.mission&&!this.mission.result&&!this.runtimeFailed){
          this.syncViewport();
          this.audio.pause(this.paused||document.hidden);
          this.notify('Graphics reconnected.');
        }
      },
      mousedown: e => {
        if (this.paused || (this.phoneOpen&&!this.phoneCollapsed) || this.instrumentView || !this.mission || this.mobile) return;
        if (e.button === 2) { this.setAiming(true); this.dragging = true; }
        if (e.button === 0) { if (this.aiming) this.shoot(); else this.capture(); }
      },
      mouseup: e => { if (e.button === 2) { this.setAiming(false); this.dragging = false; } },
      contextmenu: e => e.preventDefault(),
    };
    for (const [name, fn] of Object.entries(this.handlers||{})) {
      eventTarget(name, this.renderer.domElement).addEventListener(name, fn);
    }
  }
  capture() { if(this.mobile)return; try { this.renderer.domElement.focus(); const promise = this.renderer.domElement.requestPointerLock?.(); promise?.catch?.(() => {}); } catch {} }
  resize() {
    const w=this.container.clientWidth,h=this.container.clientHeight;
    if(!w||!h)return;
    const ratio=renderPixelRatio({mobile:this.mobile,compatibility:this.compatibility,quality:this.settings.quality,deviceRatio:devicePixelRatio,width:w,height:h,adaptiveScale:this.renderBudget?.scale});if(Math.abs(this.renderer.getPixelRatio()-ratio)>.001)this.renderer.setPixelRatio(ratio);
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
    // CSS owns canvas size. Inline pixel heights become stale on iOS browser toolbars.
    this.renderer.setSize(w,h,false);
  }
  syncViewport() {
    const w=this.container.clientWidth,h=this.container.clientHeight;
    const size=this.renderer.getSize(this.renderSize);
    if(w&&h&&(size.x!==w||size.y!==h||Math.abs(this.camera.aspect-w/h)>.001))this.resize();
  }
  applySettings(settings) {
    this.settings = settings; this.audio.setSettings(settings);
    this.renderer.toneMappingExposure=1.16*THREE.MathUtils.clamp(settings.brightness??1,.75,1.75);
    this.renderer.shadowMap.enabled = !this.compatibility&&settings.quality !== 'low';if(this.mobile){this.flash.shadow.mapSize.set(512,512);this.overhead.shadow.mapSize.set(512,512);} this.resize();
  }
  start(mission,gender){
    if(this.disposed)return Promise.resolve(false);
    if(this.startPromise)return this.startTask.mission===mission?this.startPromise:Promise.reject(new Error('An assignment is already being prepared. Cancel it before starting another.'));
    const task=new StartTask(value=>this.hooks?.loading?.(value));task.mission=mission;this.startTask=task;this.starting=true;task.generation=++this.startGeneration;this.runtimeFailed=false;
    const pending=this.runStart(mission,task);this.startPromise=pending;return pending;
  }
  async runStart(mission,task){
    const pauseRevision=this.pauseRevision;let assembled=false;const baseline=new Set(this.scene?.children||[]);
    try{
      await task.stage('Preparing your assignment',.02,'Your progress and coins are safe.');
      if(this.contextLost)throw new GraphicsStartupError();
      checkStartupContext(this.renderer);
      await task.wait(this.ensureAssets(),{timeout:45000,message:'Character files are taking too long. Check your connection and retry.'});task.check();
      if(this.disposed||task.generation!==this.startGeneration)throw canceledStart();
      if(this.contextLost)throw new GraphicsStartupError();
      checkStartupContext(this.renderer);
      await task.stage('Preparing your character',.36,'Reusing downloaded models and movement');
      assembled=true;
    this.setPhoneOpen(false);this.waitBreak?.dispose();this.paused=true;this.audio.pause(true);this.clearEffects();this.clearNPCs();this.weapon?.removeFromParent();this.playerGear?.dispose();this.player.dispose?.();this.scene.remove(this.player.root); const profile=profileFor(mission.save);this.playerProfile=profile;this.player = makePlayer(this.assets,profile.gender,profile); this.scene.add(this.player.root);this.playerGear=playerAccessories(this.player);this.waitBreak=new WaitBreak(this.player);
    this.player.root.add(this.weapon); this.weapon.position.set(.33, 1.23, .15);
    this.mission = mission;await this.prepareCountryForStart(mission.country,task);this.steadyLighting?.install(this.player.root);if(this.hospitals[0].group.userData.evening)this.hospitals[0].group.userData.evening.began=this.time;for(const entrance of this.hospitals[0].entrances){entrance.open=false;updateEntrance(entrance,false,10);}this.cameraZoom=1; this.playerPos.set(0, 0, 30); this.yaw = Math.PI; this.pitch = -.06;this.player.root.position.copy(this.playerPos);
    this.stairTravel=null;
    this.setFloor(0); this.paused = true; this.aiming = false;this.weaponDrawn=false;this.weaponSlots={};this.setWeapon(mission.save.loadout?.weapon||'pistol',true); this.keys.clear(); this.crouched = false;this.crouchWeight=0;
    const info=weaponInfo(mission.save);this.ammo=info.capacity;this.reserve=info.reserve;this.reloading=0;this.shotCooldown=0;this.maxStamina=100+(mission.save.upgrades.vitals||0)*25;this.stamina=this.maxStamina;this.sprintExhausted=false;this.sprintReleased=true;this.playerSpeed=0;this.impairment=0;this.playerCollapse=null;this.itchUntil=0;this.antidoteProtectionUntil=0;this.blackout=0;this.flashlight=false;
    this.nextMirrorTrim=0;const firstOutage = 150 + mission.random() * 90; this.nextBlackout = powerOutages(mission) ? firstOutage : Infinity; this.nextPA = 85 + mission.random()*35;this.paPageIndex=0; this.coughCooldown = 3; this.impairmentTotal=0; this.exposureSource=null; this.policeSpawned = false; this.captureTime = 0;
    this.guidanceSeen=new Set();this.visited = new Set();this.crowdIndex=null; this.npcClock = 0;
    for(const layout of this.levels){
      for(const d of layout.doors){d.open=d.id.endsWith('-back')&&layout.rooms.find(r=>r.id===d.room)?.kind!=='lab';d.angle=d.open?d.openAngle:0;d.pivot.rotation.y=d.angle;}
      const door=layout.stairDoor;
      if(door){door.open=false;door.manualClosed=false;door.closeAt=0;door.angle=0;door.pivot.rotation.y=0;}
    }
    let count=0;for(const _ of this.spawnNPCBatches()){await task.stage('Preparing hospital staff',.46+Math.min(.13,++count*.006),'Arranging this assignment’s doctors and patients');}
    this.life=new HospitalLife(this,{deferSetup:true});count=0;for(const _ of this.life.setupBatches()){await task.stage('Preparing hospital life',.60+Math.min(.17,++count*.006),'Setting up consultations, visitors and wards');}
    await task.stage('Preparing objectives',.79,'Setting up evidence and mission interactions');
    this.visitors=new HospitalVisitors(this);this.systems=new MissionSystems(this);this.incidents=new HospitalIncidents(this);this.incidents.setup();this.objectives=new AssignmentObjectives(this);this.antidotes=new AntidoteStations(this);this.covert=new CovertAssignments(this);this.extras=new HospitalExtras(this);this.arrivals=new EmergencyArrivals(this);
    localizeSigns(this.scene,this.interiorStyle?.profile);
    await task.stage('Preparing patient details',.84,'Finishing the hospital scene');
    this.escapeThreats=new EscapeThreats(this);this.combat=new CombatDamage(this);this.securityResponse=new SecurityResponse(this);this.targetThreat=new TargetThreat(this);this.targetOffice=new TargetOfficeInteraction(this);this.playerSeated=null;this.seatMotion=null;this.cover?.dispose();this.cover=new CoverSystem(this);this.patientDetails=new PatientDetails(this);this.systems.prepare();this.playerGear.update(mission.save);this.player.root.visible=true;
    this.camera.position.set(.6,2.4,33.5);this.updateCamera(.1,true);this.updateLights();
    for(const n of this.npcs)n.visual.root.visible=n.floor===0&&distance(n.pos,this.playerPos)<34;
    this.updateExterior();
    this.steadyLighting?.install(this.scene);
    await task.stage('Preparing graphics',.90,'Getting the entrance, lights and characters ready');
    await prepareGameplayGraphics(this,task);
    await task.stage('Opening the hospital',.98,'Drawing your first frame');
    drawFirstGameplayFrame(this);task.check();
    this.paused=document.hidden||pauseRevision!==this.pauseRevision;this.clock.getDelta();this.lastFrameAt=-Infinity;
    this.audio.settings.suppressor=!!mission.save.upgrades.suppressor;this.audio.footwearLevel=mission.save.upgrades.shoes||0;this.introPending=true;
    // Audio is optional: browser permission or a slow sound download cannot gate play.
    if(!this.paused)this.audio.start().catch(()=>{});
    this.emitHUD();this.lastStart={compatibility:!!this.compatibility,milliseconds:Math.round(performance.now()-task.started),npcs:this.npcs.length,resources:{...this.renderer.info.memory},country:mission.country.id};return true;
    }catch(error){
      if(assembled&&!this.disposed){this.retireMission();const keep=new Set([...baseline,this.player.root,...this.hospitals.map(h=>h.group)]);for(const root of [...this.scene.children])if(!keep.has(root)){root.removeFromParent();disposeObjectResources(root,{textures:true});}this.renderer.renderLists.dispose();}
      if(error?.name==='AbortError')return false;
      throw error;
    }finally{task.dispose();if(this.startTask===task){this.startTask=null;this.startPromise=null;this.starting=false;}}
  }
  async prepareCountryForStart(country,task){
    for(const floor of this.countryBatches(country))await task.stage('Preparing hospital floors',.39+floor*.015,`${FLOORS[floor]} · ${country.name}`);
    if(this.interiorStyle?.loadArt)await task.wait(this.interiorStyle.loadArt(task.signal),{timeout:18000,message:'Hospital artwork could not load. Please retry.'});
  }
  async showMenuHospital(country=DEFAULT_HOSPITAL){
    this.menuCountry=country;
    await yieldToBrowser();
    if(this.startPromise)await this.startPromise.catch(()=>{});
    if(this.disposed||this.mission||this.presentationOnly||country!==this.menuCountry)return;
    if(this.siteSignature!==`menu:${country.id}`){
      for(const _ of this.countryBatches(country,{preview:true})){}
    }
    // Each interior owns its request. Rebuilding the floor cancels obsolete art loads.
    await this.interiorStyle?.loadArt?.();
  }
  *countryBatches(country,{preview=false}={}){
    if(!country)return;
    const mission=preview?{country,playMode:'story'}:this.mission;
    if(this.audio&&!preview){this.audio.countryId=country.id;this.audio.voicePlayMode=storyVoiceMode(mission);}
    const level=(preview?country.index+1:mission?.round)||1,expanded=level>=6;
    const floors=preview?[0]:missionFloorIds(level);
    const signature=preview?`menu:${country.id}`:`${country.id}:${mission?.playMode||'freestyle'}:${floors.length}:${expanded}:${!!mission?.terror}:${mission?.mode||''}:${mission?.type}`;
    if(this.siteSignature===signature)return;
    this.floorRelease = null;
    this.steadyLighting?.dispose();this.steadyLighting=null;for(const hospital of this.hospitals)disposeHospital(hospital,this.materials);
    this.interiorStyle?.dispose();this.defaultMaterials??=this.materials;this.materials=this.defaultMaterials;this.interiorStyle=null;this.hospitals=[];this.siteId=null;this.siteSignature=null;
    this.levels=floors.map(i=>makeLayout(i,country.index,expanded,mission?.type==='rescue',hospitalHasLift(country)));
    if(!preview||!country.default)for(const l of this.levels){l.publicFloors=publicFloorIds(level);l.stairFloors=l.hasLift?l.publicFloors:[3,...l.publicFloors];}
    this.defaultMaterialColors??=Object.fromEntries(Object.entries(this.defaultMaterials).filter(([,m])=>m?.color).map(([key,m])=>[key,m.color.clone()]));for(const [key,colour]of Object.entries(this.defaultMaterialColors))this.defaultMaterials[key].color.copy(colour);
    const palette=country.id==='china'?{accent:'#3a6985',wall:'#e6e4df'}:{accent:country.accent,wall:'#d6e0e5'};
    if(!country.default){this.materials.stripe.color.set(palette.accent);this.materials.blue.color.set(palette.accent).multiplyScalar(.72);this.materials.trim.color.set(palette.accent).multiplyScalar(.39);this.materials.wall.color.set(palette.wall).lerp(new THREE.Color(palette.accent),.045+(country.index%4)*.012);}
    const defaultPreview=preview&&country.default;
    this.interiorStyle=defaultPreview?null:createInterior(this.materials,mission);if(this.interiorStyle)this.materials=this.interiorStyle.materials;
    for(const layout of this.levels){
      const h=defaultPreview?this.buildFloor(layout):buildHospital(layout,this.materials,country,this.interiorStyle?.profile,{infiltration:!!mission?.china,story:mission?.playMode==='story'&&!mission.terror&&mission.mode!=='terror'});
      this.hospitals.push(h);this.scene.add(h.group);yield layout.floor;
    }
    // The four motion-lit country hospitals use the original player-local
    // light pool. The default hospital keeps its current fixed rendering.
    if(!defaultPreview){
      this.steadyLighting=new SteadyLighting(this,{fixed:country.default||!motionLighting(mission)});
      for(const h of this.hospitals)this.steadyLighting.install(h.group);
      if(!preview)this.steadyLighting.install(this.player?.root);
    }
    this.navLayouts=preview?[]:this.levels.map((l,i)=>makeNavigation(l,this.hospitals[i].colliders));
    if(preview)this.floor=0;
    this.siteId=country.id;this.siteExpanded=expanded;this.siteSignature=signature;this.cameraObstacleCache=null;this.renderer.renderLists.dispose();
  }
  prepareCountry(country){for(const _ of this.countryBatches(country)){} }

  setFloor(floor, {stairArrival = false} = {}) {
    const previousFloor = this.hospitals[this.floor];
    this.floor = floor;
    this.stairViewLayout = null;
    if (stairArrival) this.nextMirrorTrim = (this.mission?.elapsed ?? 0) + .5;
    else trimMirrorMemory(this.hospitals,floor);
    this.antidotes?.update();
    syncStairFloors(this);
    this.npcs.forEach(n => n.visual.root.visible = !n.hiddenDormant&&n.floor === floor && !n.evacuated);
    if (this.mobile && previousFloor?.group.visible === false) {
      if (stairArrival) this.floorRelease = {group:previousFloor.group, readyAt:this.time + .65};
      else releaseHiddenFloorGraphics(previousFloor.group, this.scene);
    }
    this.flash.shadow.needsUpdate = this.flashlight||!this.flash.shadow.map;
  }
  setPhoneOpen(value){
    if(value&&!canTakeBreak(this))return false;
    this.phoneOpen=!!value;this.phoneCollapsed=false;this.smoking=false;this.audio.phoneMusic=false;this.keys.clear();this.resetTouch();this.aiming=false;this.crouched=false;this.weaponDrawn=false;this.weapon&&(this.weapon.visible=false);this.waitBreak?.update(this.phoneOpen,false,this.time);if(!value)this.camera?.clearViewOffset?.();if(value)document.exitPointerLock?.();return true;
  }
  setPhoneCollapsed(value){this.phoneCollapsed=!!value&&this.phoneOpen;this.keys.clear();this.resetTouch();this.aiming=false;if(this.phoneCollapsed)this.camera?.clearViewOffset?.();}
  toggleSmokeBreak(){if(!this.phoneOpen||!isOutsideHospital(this.floor,this.playerPos))return false;this.smoking=!this.smoking;return true;}
  pause(value,{preserveRun=false}={}) { if(this.disposed)return;this.pauseRevision++;this.paused = value;this.lastFrameAt=-Infinity;this.clock.getDelta(); if(value&&preserveRun)this.liftRunState=!!this.touchInput.sprint;const run=preserveRun?(this.liftRunState??this.touchInput.sprint):false;this.keys.clear(); this.resetTouch();this.touchInput.sprint=!!run; this.aiming = false; this.audio.pause(value);if(!value)this.liftRunState=null; if(value){this.objectives?.china?.recorder.end(false);if(this.mission?.china)this.mission.china.progress=0;document.exitPointerLock?.();} }
  stop() { this.startGeneration++;this.startTask?.cancel();this.retireMission(); }
  retireMission() { this.stairTravel=null;this.liftRunState=null;this.setPhoneOpen(false);this.waitBreak?.clearSmoke();updateNightSky(this.hospitals?.[0]?.group,false,this.time);updateEveningWeather(this.hospitals?.[0]?.group,false,this.time);this.scene.background?.set?.('#182c3b');if(this.scene.fog&&this.scene.background?.isColor)this.scene.fog.color.copy(this.scene.background);this.pause(true);this.clearEffects(); this.weaponDrawn=false; this.player.root.visible = false; this.clearNPCs();this.mission=null;this.systems=null; this.flashlight = false; this.blackout = 0; this.setFloor(0);this.renderer.renderLists.dispose(); }
  clearNPCs() { this.crowdIndex=null;this.cover?.dispose();this.cover=null;this.combat?.dispose();this.combat=null;this.playerInjury=null; this.escapeThreats?.dispose();this.escapeThreats=null;this.targetThreat=null;this.targetOffice=null;this.securityResponse?.dispose();this.securityResponse=null; this.arrivals?.dispose();this.arrivals=null; for(const level of this.levels||[])for(const door of level.doors){delete door.traffic;delete door.manualClosed;}this.cameraObstacleCache=null;this.patientDetails?.dispose();this.patientDetails=null;this.extras?.dispose();this.extras=null;this.covert?.dispose();this.covert=null;this.antidotes?.dispose();this.antidotes=null;this.objectives?.dispose();this.objectives=null;this.visitors?.dispose();this.visitors=null;this.incidents?.dispose();this.incidents=null;this.life?.dispose(); this.life=null; for (const n of this.npcs) {n.visual.root.removeFromParent();if(n.visual.dispose)n.visual.dispose();else disposeObjectResources(n.visual.root);} this.npcs = []; }
  clearEffects(){for(const effect of this.effects){effect.mesh.removeFromParent();disposeObjectResources(effect.mesh);}this.effects.length=0;}
  handleVisibility(){
    if(this.disposed)return;
    if(document.hidden){this.resumeStoryAudio=!!this.storyMusic&&this.audio.enabled;this.renderer.setAnimationLoop(null);this.audio.pause(true);this.keys.clear();this.resetTouch();if(this.mission&&!this.paused&&!this.mission.result){this.pause(true);this.hooks.pause?.();}}
    else{this.clock.getDelta();this.lastFrameAt=-Infinity;this.performance.frames=0;this.performance.last=performance.now();this.renderer.setAnimationLoop(this.frame);if(this.resumeStoryAudio&&this.storyMusic)this.audio.pause(false);this.resumeStoryAudio=false;}
  }
  spawnNPC(person, role, floor, pos, room, id, options = {}) {
      if(!person.castCountry&&this.mission?.country)person=countryPerson(person,role,this.mission.country,this.mission.seed,id,this.npcs.length);
      person={...person,culturalAttire:culturalAttire(this.mission,person,role,id,options),voicePlayMode:storyVoiceMode(this.mission),voiceOrdinal:this.npcs.length};
      const visual = options.visual || makePlayer(this.assets, person.gender || 'male', person, role);this.steadyLighting?.install(visual.root);
      // Finish the initial idle fade before an avatar can appear in a doorway.
      visual.animate?.(0,0,.35);
      const spawnPos = options.fixed ? pos : nearestSpawnPoint(this.navLayouts[floor], pos, room);
      visual.root.position.set(spawnPos.x, 0, spawnPos.z); this.scene.add(visual.root);
      const npc = { id, name: person.name || (role === 'patient' ? 'Visitor / patient' : 'Hospital security'), role, person, floor, pos: visual.root.position, visual, room, path: [], cursor: 0, wait: this.mission.random() * 6, dead: false, speed: role === 'security' ? (this.mission.challenge?.patrolSpeed||1.35) : ['doctor','nurse'].includes(role)?1.3+this.mission.random()*.25:.8+this.mission.random()*.4, nextCough: this.mission.random() * 20, home: { x: pos.x, z: pos.z }, routine: 0 };
      visual.root.visible = floor === this.floor; npc.complicity=complicityFor(npc);this.npcs.push(npc); return npc;
  }
  spawnNPCs(){for(const _ of this.spawnNPCBatches()){} }
  *spawnNPCBatches() {
    const mission = this.mission;
    const spawn = (...args) => this.spawnNPC(...args);
    for (let floor = 0; floor < this.levels.length; floor++) {
      const layout = this.levels[floor];if(floor===3)continue;
      for (const room of layout.rooms) {
        if(room.kind==='bathroom')continue;
        const aliases = ['Dr. Simon Avery', 'Dr. Nina Walsh', 'Dr. Mateo Ruiz', 'Nurse Lina Park', 'Dr. Clara Moss', 'Nurse Owen Finch', 'Dr. Isaac Rowe', 'Nurse Zoe Lane'];
        const person = { ...STAFF[(room.index + floor * 2 + 1) % STAFF.length], name: aliases[room.index].replace(/Dr\.|Nurse/, STAFF[(room.index + floor * 2 + 1) % STAFF.length].name.startsWith('Nurse') ? 'Nurse' : 'Dr.') };
        if (floor) person.name = person.name.replace(/(Avery|Walsh|Ruiz|Park|Moss|Finch|Rowe|Lane)$/, 'Bennett');
        const isTarget = mission.target.floor === floor && mission.target.room.id === room.id;
        if (isTarget) spawn(mission.target, mission.target.name.startsWith('Nurse') ? 'nurse' : 'doctor', floor, { x: room.center.x, z: room.center.z + (room.kind === 'imaging' ? 4 : -1.5) }, room, 'target');
        else if (!(floor>3&&room.index>3)&&!['utility', 'morgue'].includes(room.kind)) spawn(person, person.name.startsWith('Nurse') ? 'nurse' : 'doctor', floor, { x: room.center.x, z: room.center.z + (room.kind === 'imaging' ? 4 : -1.5) }, room, `staff-${floor}-${room.index}`);
        yield room.id;
      }
      for (const [i, p] of [[0, { x: 4.7, z: 18 }], [1, { x: -20, z: 1.7 }], [2, { x: 22, z: -2 }], [3, { x: 7, z: 29 }]]) { if(floor>3&&i>1)continue;const patient=spawn({ gender: i % 2 ? 'female' : 'male', skin: i % 2 ? '#bf8c6c' : '#d9b296', hair: '#62594e' }, 'patient', floor, p, null, `patient-${floor}-${i}`); patient.contamination = i === 1 ? 30 : i === 2 ? ((mission.seed+floor*17)%5===0?180:60) : 0; }
      for(let i=0;i<securityCount(mission.round,mission.playMode,mission.difficulty);i++){if((i===0?0:this.levels.filter(l=>l.floor!==3)[(i-1)%this.levels.filter(l=>l.floor!==3).length].floor)!==floor)continue;const p=i===0?[...this.navLayouts[0].cells.values()].map(c=>world(c.x,c.z)).filter(p=>p.z>35&&this.canStand(p.x,p.z,.3,0)).sort((a,b)=>distance(a,{x:5.4,z:38})-distance(b,{x:5.4,z:38}))[0]||{x:0,z:39}:i%2?world(10,8):world(3,14);const guard=spawn({skin:'#bd9275',hair:'#302b26'},'security',floor,p,null,`security-${i}`,{fixed:i===0});guard.outsideGuard=i===0;guard.guardPost={...p};guard.stationary=i===0||i%3===2;guard.wait=0;}
      yield floor;
    }
  }
  say(text, label = 'PUBLIC ADDRESS') { if(this.mission)this.nextPA=Math.max(this.nextPA||0,this.mission.elapsed+75);this.hooks.announcement?.({ text:announcementCaption(this.mission?.country.id==='nigeria'?nigerianCaption(text):text), label }); this.audio.announce?.(text); }
  notify(text, kind = 'info') { if(kind==='guidance'){if(this.settings.helpfulGuidance===false)return;this.guidanceSeen??=new Set();if(this.guidanceSeen.has(text))return;this.guidanceSeen.add(text);}this.hooks.notify?.({ text, kind }); }
  toggleDuck(){this.cover?.leave();this.touchInput.crouch=!this.touchInput.crouch;this.touchInput.hide=false;}
  toggleHide(){if(this.mission&&!this.paused){this.cover||=new CoverSystem(this);this.cover.toggle();}}
  setPeek(value){if(value)this.cover?.togglePeek();this.emitHUD();}

  syncFlashlight(){
    // Keep the light/shadow slots stable: toggling intensity is immediate and
    // does not invalidate every hospital material's GPU program.
    if(!this.flash)return;
    this.flash.visible=true;this.flash.intensity=this.flashlight?(45+(this.mission?.save?.upgrades?.light||0)*20)*clamp(this.settings?.flashlightBrightness??1,.5,2.5):0;
    this.flash.distance=24+(this.mission?.save?.upgrades?.light||0)*5;this.flash.shadow.needsUpdate=this.flashlight||!this.flash.shadow.map;
    if(this.beam)this.beam.visible=this.flashlight&&this.blackout>0;this.playerGear?.setFlashlight?.(this.flashlight);
  }
  toggleFlash() { this.flashlight = !this.flashlight;this.syncFlashlight(); this.audio.tone(450, .04, .035); this.emitHUD(); }
  setTorchBrightness(value,persist=true){if(!Number.isFinite(value))return false;this.settings.flashlightBrightness=Math.min(2.5,Math.max(.5,value));this.flashlight=true;this.syncFlashlight();if(this.flash)this.emitHUD();if(persist)this.commitTorchBrightness();return true;}
  commitTorchBrightness(){this.emitHUD();this.hooks.persist?.();}
  triggerBlackout(duration = 10) {
    if (!powerOutages(this.mission)) return;
    const tactical=this.mission.type==='standard'&&this.mission.state==='escape'&&(this.npcs.some(n=>n.role==='security'&&!n.dead)||this.npcs.some(n=>n.wasHidden&&!n.dead));this.blackout = duration+(tactical?10:0); this.mission.blackoutCount++; this.audio.sound('blackout');
    this.say('A power fault has been reported. Emergency lighting is active. Please remain calm.', 'POWER INTERRUPTION'); this.notify(this.mobile ? 'Power interrupted · Tap LIGHT to use your flashlight' : 'Power interrupted · F to use your flashlight', 'guidance');
  }
  applyDoctorDisguise(){this.patientDetails?.releaseRash();const old=this.player;this.waitBreak?.dispose();this.cover?.dispose();this.cover=null;this.playerGear?.dispose();this.weapon.removeFromParent();const person={...this.playerProfile,name:this.objectives?.china?.doctor?.name||this.playerProfile.name,hospital:this.mission.country.hospital,accent:'#d5e4e8',pants:'#87a8bb',medicalScrubs:true,hairstyle:'cropped',cap:false,glasses:false,sunglasses:false};this.player=makePlayer(this.assets,person.gender,person,'doctor');this.player.root.position.copy(this.playerPos);this.player.root.rotation.y=old.root.rotation.y;this.player.model?.traverse(o=>{if(o.isMesh&&(/hair/i.test(o.name)||/hair/i.test(o.material?.name||'')))o.visible=false;});this.scene.add(this.player.root);this.player.root.add(this.weapon);this.playerGear=playerAccessories(this.player);this.waitBreak=new WaitBreak(this.player);this.steadyLighting?.install(this.player.root);old.root.removeFromParent();old.dispose?.();}
  triggerCough(patient = {name:'Sick patient',contamination:30}) {
    if(this.mission?.elapsed<(this.antidoteProtectionUntil||0))return false;
    if(this.mission.china?.disguised||gasBlocked(this.mission.save,this.mission.random)){this.notify('Mask protected you from the gas','info');this.coughCooldown=5;return false;}
    const duration=exposureDuration(patient,this.mission.save.upgrades.filter);if(!duration)return false;
    this.impairment=Math.max(this.impairment,duration);this.impairmentTotal=Math.max(this.impairmentTotal||0,duration);this.exposureSource=patient.name;
    this.coughCooldown=5;this.notify(`Contaminated · ${Math.round(duration)}s recovery. Find a ground-floor or second-floor antidote marked + on your map.`, 'warning');return true;
  }
  seatInteractions() {
    if (this.playerSeated) return [{type:'seat', label:'Stand up', x:this.playerPos.x, z:this.playerPos.z}];
    const seats = [];
    for (const seat of this.hospitals[this.floor].seats || []) {
      // Most seats are out of reach. Only check occupants for viable prompts.
      if (seat.security || !Number.isFinite(interactionScore(this.playerPos, this.yaw, seat))) continue;
      const occupied = this.npcs.some(n =>
        n.floor === this.floor && !n.dead && !n.evacuated && distance(n.pos, seat) < .65);
      if (!occupied) seats.push({...seat, type:'seat', label:'Sit down'});
    }
    return seats;
  }
  sit(seat){if(this.playerSeated){this.seatMotion.stand();return;}if(this.weaponDrawn){this.notify('Holster your weapon before sitting.');return;}this.seatExit=this.playerPos.clone();this.playerSeated={...seat};this.seatMotion=new SeatMotion(this.playerPos,seat);this.notify('Sitting down · use again or move to stand.');}
  updateSeating(dt){const motion=this.seatMotion,p=motion.update(dt),seat=this.playerSeated;this.playerPos.set(p.x,0,p.z);this.player.root.position.set(p.x,p.y,p.z);this.player.root.rotation.y+=Math.atan2(Math.sin(seat.rotation-this.player.root.rotation.y),Math.cos(seat.rotation-this.player.root.rotation.y))*Math.min(1,dt*9);this.player.animate?.(this.time,0,dt);this.player.poseActivity?.('rest',this.time);this.player.poseSeated?.(p.weight,p.lean);this.playerGear?.update(this.mission.save);this.playerSpeed=0;if(motion.done&&!motion.target){this.playerSeated=null;this.seatMotion=null;this.playerPos.copy(this.seatExit);this.player.root.position.copy(this.playerPos);}}

  nearestInteractable() {
    if(this.stairTravel)return null;
    let best = null, score = Infinity;
    const extras=[...(this.escapeThreats?.interactions()||[]),...(this.extras?.interactions()||[]),...this.seatInteractions()];
    for (const i of [...extras.filter(i=>i.type==='extra-help'),...this.hospitals[this.floor].interactables,...(this.objectives?.interactions()||[]),...(this.antidotes?.interactions()||[]),...(this.covert?.interactions()||[]),...extras.filter(i=>i.type!=='extra-help')]) {
      if(i.type==='stairs'&&!inStairwell(this.levels[this.floor],this.playerPos))continue;
      const candidate=interactionScore(this.playerPos,this.yaw,i);
      if(candidate<score&&this.interactionVisible(i)){best=i;score=candidate;}
    }
    for (const n of this.npcs) {
      if (n.hiddenDormant||n.floor !== this.floor || n.dead || n.evacuated) continue;
      if (best && (best.type==='door'||best.type.startsWith('china-')||best.type.startsWith('extra-')||['directory','schedule','log','elevator','antidote','covert-document','covert-capsule','covert-cup'].includes(best.type))) continue;
      const candidate=interactionScore(this.playerPos,this.yaw,n.pos,2.3);
      if(candidate<score&&this.lineOfSight(this.playerPos,n.pos)){best={type:'npc',npc:n,x:n.pos.x,z:n.pos.z,label:'Inspect staff badge'};score=candidate;}
    }
    if(best?.type==='stairs'&&best.destination===3&&!this.canTravelToFloor(3)){
      return {...best,label:'Restricted basement stairs · access pass required'};
    }
    return best;
  }
  interactionVisible(i){
    const from={x:this.playerPos.x,y:1.5,z:this.playerPos.z},to={x:i.x,y:1.5,z:i.z};
    return !this.hospitals[this.floor].colliders.some(c=>{
      if(c.object===i.door||!['wall','door'].includes(c.type)&&!c.object)return false;
      const hit=c.object?.pivot?segmentDoor3D(from,to,c.object):segmentHit3D(from,to,obstacleBounds(c));return hit!==null&&hit<.97;
    });
  }
  interact() {
    if(this.paused||this.contextLost)return;const china=this.objectives?.china;if(china?.poisonAction||china?.mixingApproach){china.interact({type:'china-poison'});this.emitHUD();return;}
    const i = this.nearestInteractable(); if (!i) return;
    if(i.type==='stairs'){
      if(i.destination===3&&!this.canTravelToFloor(3)){
        this.notify(this.mission.china?'Complete your stolen identity, camera and disguise before entering the basement.':`Basement stairs locked · collect the access pass in ${evidenceLabel(this.mission.country)}`,'warning');
      }else beginStairs(this,i);
      return;
    }
    if(i.type==='threat-search'){this.escapeThreats?.interact(i);return;}
    if(i.type==='seat'){this.sit(i);return;}
    if(i.type.startsWith('china-')){this.objectives?.china?.interact(i);return;}
    if(i.type.startsWith('extra-')){this.extras?.interact(i);return;}
    if(i.type.startsWith('covert-')){this.covert?.interact(i);return;}
    if(['directory','schedule'].includes(i.type)&&this.mission.china){const c=this.mission.china;c.officeDiscovered=true;this.mission.clue(i.type);const room=this.objectives.china.office;this.hooks.clue?.({title:`${this.mission.china.doctorName} · office assignment`,source:'Hospital staff notice',text:`${room.name}, room ${room.number}, ${FLOORS[room.floor].toLowerCase()}. ${this.mission.china.doctorName}’s scheduled absence is listed on the rota.`});this.notify('Office location recorded in the journal.','clue');this.emitHUD();return;}
    if(['directory','schedule'].includes(i.type)&&this.mission.type==='rescue'&&!this.mission.recordsNotice){this.mission.recordsNotice=true;this.hooks.clue?.({title:'Restricted access trail',source:'Hospital notice',text:`Access passes are issued from ${evidenceLabel(this.mission.country)}. Steal the theatre key from the roaming maintenance clinician during an unwitnessed moment. Follow their files, cafeteria and bathroom errands.`});this.emitHUD();return;}
    if(i.type==='triage'){this.notify('Triage · emergency assessment near the entrance. Records is the separate administration office shown on the map.');return;}
    if(i.type==='antidote'){this.antidotes?.use(i);return;}
    if (i.type === 'door') {
      if(i.door.stairwell){
        if(!i.door.open&&Math.abs(i.door.angle)<.025)i.door.openAngle=this.playerPos.z>i.door.z?-Math.PI/2:Math.PI/2;
        this.requestDoor(i.door,!i.door.open);
        this.emitHUD();
        return;
      }
      if((this.objectives?.china?.handleDoor(i.door)||this.covert?.advanced?.handleDoor(i.door))){this.emitHUD();return;}
      if(this.mission.china&&this.floor===3){if(!this.mission.china.ready){this.notify('Basement requires the locked office, stolen ID, covert camera and complete uniform.','warning');return;}i.door.locked=false;}
      if(i.door.locked&&i.door.keyId==='office-monitored'){this.notify('The doctor is monitoring this office. Wait for their scheduled absence.','guidance');return;}
      if(i.door.locked){if(this.mission.keys.includes(i.door.keyId)){i.door.locked=false;this.notify(i.door.keyId==='laboratory'?'Laboratory door unlocked':'Theatre door unlocked','clue');this.systems.navigation=[];}else{this.notify(i.door.keyId==='laboratory'?'Locked · find the Laboratory / Research service key in Records':i.door.keyId==='theatre'?(this.mission.type==='rescue'?'Locked · steal the theatre key from the roaming maintenance clinician':'Locked · find the theatre key in Maintenance or on the charge nurse'):'This door is locked.');return;}}
      this.requestDoor(i.door,!i.door.open);
    }
    if (['directory', 'schedule', 'log'].includes(i.type)) {
      if(i.type==='directory'&&this.mission.type==='standard'&&!this.mission.recordsNotice){if(this.floor!==this.mission.informationBoardFloor){this.notify('General department information · check the other hospital information boards for current notices.');return;}this.mission.recordsNotice=true;const room=evidenceRoom(this.mission.country);this.mission.recordsLocation=room;this.hooks.clue?.({title:'Locate the rota',source:'Hospital information',text:`Consult the doctor’s rota to locate your assigned doctor. The confidential rota is in ${evidenceLabel(this.mission.country)}. ${this.covert?.rotaSearch?'Wait outside Room 205 for the appointment to finish before searching its cupboard.':'Wait for the custodian to leave, then collect the document unseen.'}`});this.notify(`Locate ${evidenceLabel(this.mission.country)}`,'clue');this.emitHUD();return;}
      if(this.covert?.restrictClue(i.type))return;
      const clue = this.mission.clue(i.type);
      if (clue) { this.emitHUD();this.audio.sound('clue'); this.hooks.clue?.(clue); this.notify(clue.title, 'clue'); }
      else this.notify(this.mobile ? 'Already recorded · Tap the journal icon to review it' : 'Already recorded in your clue journal · J');
    }
    if(i.type==='photo-subject'){this.notify(this.mobile?'Center the document in the camera and tap PHOTO':'Center the document in the camera, aim and click to take a photograph');return;}
    if(i.type==='office-key-drawer'){this.objectives.keyOffices.interact(i);return;}
    if(i.type==='mission-key'){this.objectives.collect(i);return;}
    if(i.type==='rescue-cuff'){this.objectives.rescue?.interact(i);this.emitHUD();return;}
    if(i.type==='release-patient'){this.objectives.release();this.emitHUD();return;}
    if (i.type === 'npc') {
      const n = i.npc;
      if(n.basementKeyCarrier&&!this.mission.keys.includes('basement')){this.hooks.keyGuard?.(n);return;}
      if(n.keyCarrier&&!this.mission.keys.includes('theatre')){this.objectives?.steal(n);this.emitHUD();return;}
      if(n.recruit){this.incidents?.interact(n);return;}
      if (n.role === 'patient') this.notify('Patient / visitor · protected. Harming a patient ends the mission.', 'warning');
      else if (n.role === 'security' || n.role === 'police'){n.guardInspectionUntil=this.mission.elapsed+2.5;this.notify('Hospital security · checking for prohibited items.');}
      else if (n.id === 'target') { if(this.mission.identify()===false){this.notify('Cross-check this badge with the wing handover log first','warning');return;} this.audio.sound('clue'); this.notify(`Identity confirmed · ${n.name}`, 'clue'); this.hooks.badge?.({ name: n.name, target: true, role: n.person.role }); }
      else this.hooks.badge?.({ name: n.name, target: false, role: n.person.role });
    }
    if(i.type==='elevator'){const lift=this.hospitals[this.floor].lift;if(lift){lift.open=true;lift.closeTimer=3.5;lift.selectionUsed=false;this.audio.sound('door');this.notify('Lift opening · walk inside to choose your floor');}else if(this.hooks.lift)this.hooks.lift(this.floor);}
    if (i.type === 'exit') {
      this.completeEscape();
    }
    this.emitHUD();
  }
  canTravelToFloor(dest){return !!this.levels[dest]&&(dest!==3||!!this.mission&&(this.mission.china?this.mission.china.ready:this.mission.type!=='standard'&&this.mission.keys.includes('basement')));}
  travelToFloor(dest){
    if(!this.mission||!Number.isInteger(dest)||dest<0||dest>=this.levels.length||dest===this.floor||this.levels[this.floor]?.hasLift===false)return false;
    if(dest===3&&this.mission.china&&!this.mission.china.ready){this.notify('Complete your stolen identity, camera and disguise before entering the basement.','warning');return false;}
    if(dest===3&&!this.mission.china&&(this.mission?.type==='standard'||!this.mission?.keys.includes('basement'))){this.notify(`Basement lift locked · collect the access pass in ${evidenceLabel(this.mission.country)}`);return false;}
    const run=this.liftRunState??this.touchInput.sprint;this.keys.clear();this.resetTouch();this.touchInput.sprint=run;this.queuedTouchRay=null;this.captureTime=0;if(this.securityResponse)this.securityResponse.restraining=null;this.cameraObstacleCache=null;const lift=this.hospitals[dest].lift;if(lift){lift.open=true;lift.closeTimer=3.5;setLiftOpening(lift,1);lift.choosing=false;lift.selectionUsed=true;}this.playerPos.set(this.levels[dest].elevator.x,0,lift?lift.faceZ-1.1:this.levels[dest].elevator.z+3);this.player.root.position.copy(this.playerPos);this.yaw=0;this.setFloor(dest);this.audio.sound('door');this.updateCamera(.2,true);this.notify(`${FLOORS[dest]} · ${FLOOR_THEMES[dest]}`);this.emitHUD();return true;
  }
  aimingAtTarget(ray=this.aimRay()){
    const n=this.npcs.find(n=>n.id==='target'&&!n.dead&&n.floor===this.floor);if(!n)return false;
    const hit=bodyHit(n.visual,ray,weaponInfo(this.mission.save,this.weaponKind).range);if(!hit)return false;
    return this.aimIsClear(ray,hit.point);
  }
  aimIsClear(ray,point){
    return !this.hospitals[this.floor].colliders.some(c=>{
      if(this.weaponKind==='sniper'&&c.bulletGlass)return false;
      const t=c.object?.pivot?segmentDoor3D(ray.origin,point,c.object):segmentHit3D(ray.origin,point,obstacleBounds(c));
      return t!==null&&t<.99;
    });
  }
  yieldOfficeExit(n,room){
    if(!n||n.dead||n.floor!==this.floor||!room)return;
    n.officeExitRoom=room;n.officeExitUntil=this.mission.elapsed+12;
    const door=this.levels[n.floor].doors.find(d=>d.room===room.id&&distance(n.pos,d)<2.1&&distance(this.playerPos,d)<3.5);if(!door||n.officeYield)return;
    const across=Math.abs(door.x-room.center.x)>Math.abs(door.z-room.center.z),inside=Math.sign(across?room.center.x-door.x:room.center.z-door.z)||1;
    const goals=[-1,1].map(t=>across?{x:door.x+inside*1.4,z:door.z+t*1.7}:{x:door.x+t*1.7,z:door.z+inside*1.4}).filter(p=>this.canStand(p.x,p.z,.32,n.floor)&&distance(p,this.playerPos)>.8);
    const goal=goals.sort((a,b)=>distance(n.pos,a)-distance(n.pos,b))[0];if(goal){n.officeYield={goal,until:this.mission.elapsed+12,door};n.activity=null;n.reaction=0;n.wait=0;this.routeNPC(n,goal);}
  }
  prepareOfficeYield(n){
    if(!n.officeYield&&n.officeExitUntil>this.mission.elapsed)this.yieldOfficeExit(n,n.officeExitRoom);
    const y=n.officeYield;if(!y)return false;
    if(this.mission.elapsed>y.until||n.floor!==this.floor||distance(this.playerPos,y.door)>4){n.officeYield=null;return false;}
    n.reaction=0;n.wait=0;
    if(distance(n.pos,y.goal)<.3){n.path=[];n.activity='rest';}else{n.activity=null;if(n.cursor>=n.path.length)this.routeNPC(n,y.goal);}
    return true;
  }
  drawWeapon({aiming=false,ray=null}={}){
    const m=this.mission;if(!m||m.result||this.paused||!m.weaponRequired)return false;
    if(this.checkAssignmentWeaponWitness(aiming,ray))return false;
    if(m.type==='rescue'&&this.floor!==3){this.notify('Keep the rescue weapon holstered until you enter the basement.','guidance');return false;}
    if(m.type==='standard'&&!m.targetDown&&!m.policeAlert){
      const confronting=aiming&&this.aimingAtTarget(ray||this.aimRay());
      m.legitimateDraw=!!confronting;
      if(!confronting&&this.weaponWitness()){this.weaponDrawn=false;this.aiming=false;m.finish(false,'A witness saw you draw a weapon without confronting the assigned target.');this.finish();return false;}
    }
    this.weaponDrawn=true;this.targetThreat?.update();return true;
  }
  checkAssignmentWeaponWitness(aiming=this.aiming,ray=null){
    const m=this.mission;
    if(m.type==='standard'||!m.weaponRequired||m.result)return false;
    // The operating team's separate alarm runs after input commits. A fleeing
    // doctor crossing the reticle must never cancel that escape mid-frame.
    const operatingAlarm=m.china&&this.floor===3&&(aiming||this.objectives?.china?.escape?.active);
    const witness=this.weaponWitness(false,n=>!n.hiddenDormant&&!(operatingAlarm&&n.operationDoctor)&&
      distance(n.pos,this.playerPos)<(m.challenge?.witnessRange||11));
    if(!witness)return false;
    if(aiming){
      ray??=this.aimRay();
      let nearest=weaponInfo(m.save,this.weaponKind).range,target=null,point=null;
      for(const n of this.npcs){
        if(n.floor!==this.floor||n.hiddenDormant||n.dead||n.evacuated)continue;
        const hit=bodyHit(n.visual,ray,nearest);
        if(hit){nearest=hit.distance;target=n;point=hit.point;}
      }
      if(target?.operationDoctor&&!target.rescueSurrendered&&this.aimIsClear(ray,point))return false;
    }
    this.weaponDrawn=false;this.aiming=false;
    m.finish(false,'A witness saw you holding a weapon without aiming at an assigned doctor.');
    this.finish();
    return true;
  }
  weaponWitness(patientsOnly=false,eligible=()=>true){return this.npcs.find(n=>eligible(n)&&(!patientsOnly||n.role==='patient')&&!n.dead&&!n.evacuated&&!n.baby&&!n.blind&&!n.lying&&(!n.rescuePatient||this.mission.type!=='standard')&&n.recruit?.state!=='recruited'&&n.floor===this.floor&&seesDrawnWeapon(n.pos,this.playerPos,n.visual.root.rotation.y,this.lineOfSight(n.pos,this.playerPos),this.mission.challenge?.witnessRange||11));}
  setAiming(value){if(value&&!this.mission?.photoOnly&&!this.weaponDrawn&&!this.drawWeapon({aiming:true}))return;this.aiming=!!value;}
  toggleAim(){this.setAiming(!this.aiming);this.emitHUD();}
  toggleWeapon(){if(this.paused)return;if(this.mission?.photoOnly){this.setAiming(!this.aiming);this.notify(this.aiming?'Camera ready · center the evidence and take a photo':'Camera lowered');this.emitHUD();return;}if(!this.weaponDrawn){if(!this.drawWeapon())return;}else this.weaponDrawn=false;if(!this.weaponDrawn)this.aiming=false;this.notify(this.weaponDrawn?'Weapon drawn · stay out of sight':'Weapon holstered');this.emitHUD();}
  toggleMask(){if(this.mission.china?.disguised){this.notify('Keep the surgical mask on to maintain your disguise.');return;}if(!hasMask(this.mission.save)){this.notify('Buy a face mask in the character studio or Equipment first');return;}this.mission.save.loadout.mask=!this.mission.save.loadout.mask;this.hooks.persist?.();this.playerGear?.update(this.mission.save);this.emitHUD();}
  setWeapon(kind,initial=false){
    if(!this.mission)return;const info=weaponInfo(this.mission.save,kind);
    if(!initial&&this.reloading)return;
    if(!initial&&this.weaponSlots)this.weaponSlots[this.weaponKind]={ammo:this.ammo,reserve:this.reserve};
    this.weaponKind=info.id;this.mission.save.loadout.weapon=info.id;
    if(this.weapon){this.weapon.removeFromParent();disposeObjectResources(this.weapon);}this.weapon=weaponModel(info.id);this.player.root.add(this.weapon);this.weapon.position.set(.33,1.23,.15);this.weapon.visible=this.weaponDrawn;
    const slot=this.weaponSlots?.[info.id];this.ammo=slot?.ammo??info.capacity;this.reserve=slot?.reserve??info.reserve;this.reloading=0;
  }
  switchWeapon(){if(this.paused)return;if(!this.mission.save.upgrades.sniper){this.notify('Unlock the scoped rifle in Equipment');return;}this.setWeapon(this.weaponKind==='sniper'?'pistol':'sniper');this.hooks.persist?.();this.emitHUD();}
  refreshLoadout(){if(!this.mission)return;if(this.mission.china&&this.mission.save.upgrades.covertCamera)this.mission.china.camera=true;if(this.mission.save.loadout.weapon!==this.weaponKind){this.reloading=0;this.setWeapon(this.mission.save.loadout.weapon);}this.playerGear?.update(this.mission.save);if(this.audio?.settings){this.audio.settings.suppressor=!!this.mission.save.upgrades.suppressor;this.audio.footwearLevel=this.mission.save.upgrades.shoes||0;}this.emitHUD();}
  reload(){const info=weaponInfo(this.mission.save,this.weaponKind);if(this.reloading||this.ammo===info.capacity||this.reserve<=0)return;this.reloading=info.reload;this.audio.sound('reload');}
  shoot({ touch = false, aimRay = null } = {}) {
    if(this.mission?.photoOnly){if(!this.paused&&!this.mission.result)this.objectives?.takePhoto(aimRay||this.aimRay());return;}
    if ((!this.aiming && !touch) || this.paused || this.mission.result || this.shotCooldown || this.reloading) return;
    if(this.cover?.active&&!this.cover.peeking){this.notify('Tap PEEK to expose your weapon around cover.','guidance');return;}
    if (!this.ammo) { this.audio.sound('empty'); this.notify(this.mobile ? 'Magazine empty · Tap RELOAD' : 'Magazine empty · R to reload'); return; }
    if(!this.weaponDrawn&&!this.drawWeapon({aiming:true,ray:aimRay||this.aimRay()}))return;const info=weaponInfo(this.mission.save,this.weaponKind);this.ammo--; this.shotCooldown=info.cooldown;this.audio.sound(this.weaponKind==='sniper'?'rifle':'shot',{basement:(!!this.mission.china||this.mission.type==='rescue')&&this.floor===3}); this.muzzle.intensity = 12;
    this.muzzle.position.copy(this.playerPos).add(new THREE.Vector3(Math.sin(this.yaw) * .8, 1.5, Math.cos(this.yaw) * .8));
    this.targetThreat?.hearShot();this.alertCovertShot();this.hooks.shot?.();this.incidents?.hearShot(this.playerPos,this.floor);
    const ray = aimRay || this.aimRay();
    let best=null,bestHit=null,closest=info.range;
    const far=ray.origin.clone().addScaledVector(ray.direction,info.range);
    for(const c of this.hospitals[this.floor].colliders){if(this.weaponKind==='sniper'&&c.bulletGlass)continue;const hit=c.object?.pivot?segmentDoor3D(ray.origin,far,c.object):segmentHit3D(ray.origin,far,obstacleBounds(c));if(hit!==null)closest=Math.min(closest,hit*info.range);}
    for (const n of this.npcs) {
      if (n.hiddenDormant||n.floor !== this.floor || n.dead || n.evacuated) continue;
      let hit=bodyHit(n.visual,ray,closest,1+(info.assist-1)*.25);
      // Small protected patients retain their activity-specific safety envelope.
      if(n.role==='patient'&&n.hitOffset){const point=ray.intersectSphere(new THREE.Sphere(n.pos.clone().add(n.hitOffset),n.hitRadius||.46),new THREE.Vector3());if(point)hit={part:'chest',point,distance:point.distanceTo(ray.origin)};}
      if(hit&&hit.distance<closest){closest=hit.distance;best=n;bestHit=hit;}

    }
    // A visible, short-lived tracer makes aim direction legible.
    const end = ray.origin.clone().addScaledVector(ray.direction, Math.min(closest,info.range));
    if(this.weapon){this.weapon.updateWorldMatrix(true,false);this.muzzle.position.copy(this.weapon.localToWorld(new THREE.Vector3(0,0,this.weaponKind==='sniper'?1.05:.28)));}let muzzleT=1;for(const c of this.hospitals[this.floor].colliders){if(this.weaponKind==='sniper'&&c.bulletGlass)continue;const t=c.object?.pivot?segmentDoor3D(this.muzzle.position,end,c.object):segmentHit3D(this.muzzle.position,end,obstacleBounds(c));if(t!==null&&t<muzzleT)muzzleT=t;}if(muzzleT<.995){end.copy(this.muzzle.position).lerp(end,muzzleT);best=null;bestHit=null;}
    this.lastShot = { origin: ray.origin.clone(), direction: ray.direction.clone(), end: end.clone(), hitId: best?.id || null, region:bestHit?.part||null };
    const geometry = new THREE.BufferGeometry().setFromPoints([this.muzzle.position.clone(), end]);
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: '#ddefff', transparent: true, opacity: .65 })); this.scene.add(line); this.effects.push({ mesh: line, life: .085 });
    if (best) {

      const before = this.mission.state;
      const allowed=this.damageNPC(best,{...bestHit,normal:ray.direction.clone().negate()});
      if(this.floor===3)this.objectives?.china?.panicDoctors();
      if(allowed===false){this.emitHUD();return;}
      if(!allowed){this.emitHUD();return;}
      if(best.role!=='patient'){best.dead=true;beginBodyFall(best,this);best.reporting=null;this.hooks.hit?.();}
      const targetShot=this.mission.type==='standard'&&best.id==='target'&&this.mission.targetDown;
      if(targetShot){
        this.audio.targetScream?.(best.person,{x:best.pos.x,y:1.5,z:best.pos.z,floor:best.floor});
        this.audio.sound('alarm',{targetShot:true});
      }
      if ((before !== 'escape'||targetShot) && this.mission.state === 'escape'&&!this.mission.china) {
        if(this.mission.type!=='standard')this.say('Code blue. Security incident reported. All staff follow emergency protocol. Police units are responding.', 'EMERGENCY PROTOCOL');
        this.systems?.startEvacuation({targetShot});this.notify(this.mission.type==='rescue'?'Alarm raised · stop both operating doctors, release the patient and escape':(this.mission.playMode==='story'&&this.mission.story?.hidden>0?'Alarm active · security is responding.':'Escape before police arrive.'),'danger'); this.hooks.emergency?.();
      } else if(!this.mission.result&&best.id!=='target')this.notify(this.mission.china?(this.mission.targetDown?'Operating team stopped · escape with the recordings':`Operating doctors stopped · ${this.mission.operationDoctors.length}/2`):this.mission.type==='rescue'?(this.mission.targetDown?'Operation stopped · release and escort the patient':`Operating doctors stopped · ${this.mission.operationDoctors.length}/${this.objectives?.rescue?.entries.length||2}`):['security','police'].includes(best.role)?'Armed response stopped':`Accomplice bonus +${STAFF_BONUS} coins · escape to bank it`,'clue');
      if (this.mission.result) this.finish();
    } else { if(this.floor===3)this.objectives?.china?.panicDoctors();this.mission.suspicion = Math.min(100, this.mission.suspicion + (this.mission.save.upgrades.suppressor ? 8 : 20)); }
    this.emitHUD();
  }
  damageNPC(actor,hit){
    if(actor.operationDoctor&&this.mission.china&&this.mission.china.recordings.length<3){this.mission.finish(false,'You acted against an operating doctor before recording all three evidence angles.');this.finish();return false;}this.combat ||= new CombatDamage(this);const state=this.combat.damage(actor,hit);this.hooks?.hit?.();
    if(!this.mission.canDamage(actor)){if(state.dead){actor.dead=true;beginBodyFall(actor,this);}this.mission.finish(false,`You shot ${actor.name||'an innocent person'}, who was not an authorized target.`);this.finish();return false;}
    if(state.dead)return this.mission.eliminate(actor);
    this.mission.shots++;actor.reporting=null;if(actor.operationDoctor)this.objectives?.china?.panicDoctors();
    if(actor.id==='target'){this.targetThreat?.react(actor);this.targetThreat?.confirmHit();}
    this.notify(`${actor.name||'Character'} · ${hit.part} injured${injurySpeed(state)<1?' · movement impaired':''}`,'warning');
    return null;
  }
  eliminateCoffeeTarget(target){
    if(this.mission?.type!=='standard'||this.mission.targetDown||this.mission.result||target?.dead)return false;
    const allowed=this.mission.eliminate(target);if(allowed!==true)return false;
    target.dead=true;beginBodyFall(target,this);target.reporting=null;target.path=[];
    this.mission.covertDeath=true;this.mission.state='covert-escape';this.mission.timer=0;this.notify('Target down · leave through the glass entrance before anyone discovers the body','clue');this.emitHUD();return true;
  }
  alertCovertShot(){if(this.mission.covertDeath&&!this.mission.bodyDiscovered){this.mission.bodyDiscovered=true;this.mission.beginEscape(65);this.systems?.startEvacuation();this.hooks.emergency?.();}}
  allyShot(actor,target){
    if(this.mission?.type!=='standard'||!this.mission?.targetDown||this.mission.result||actor.dead||target.dead||target.evacuated||!mayHitStaff(this.mission,target)||target.floor!==actor.floor)return false;
    if(!this.lineOfSight(actor.pos,target.pos,actor.floor))return false;
    const start=actor.pos.clone().setY(1.4),end=target.pos.clone().setY(1.4),ray=new THREE.Ray(start,end.clone().sub(start).normalize()),hit=bodyHit(target.visual,ray);if(!hit)return false;
    const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([start,end]),new THREE.LineBasicMaterial({color:'#f1cc94',transparent:true,opacity:.8}));this.scene.add(line);this.effects.push({mesh:line,life:.09});
    this.alertCovertShot();this.audio.sound('shot');const allowed=this.damageNPC(target,{...hit,normal:ray.direction.clone().negate()});if(allowed!==true){this.emitHUD();return allowed!==false;}
    target.dead=true;beginBodyFall(target,this);target.reporting=null;this.emitHUD();return true;
  }
  lineOfSight(a, b,floor=this.floor) {
    if(this.objectives?.china?.glassPrivacy?.blocksSight(a,b,floor))return false;
    const dx = b.x - a.x, dz = b.z - a.z;
    const colliders=collidersInBounds(this.hospitals[floor].colliders,
      Math.min(a.x,b.x)-.01,Math.min(a.z,b.z)-.01,Math.max(a.x,b.x)+.01,Math.max(a.z,b.z)+.01);
    for (const c of colliders) {
      if(c.sightGlass)continue;
      const bounds=obstacleBounds(c);
      if((bounds.minY??0)>1.7)continue;
      const tiny=bounds.maxX-bounds.minX<.4||bounds.maxZ-bounds.minZ<.4;
      if(!tiny&&!c.object&&(c.maxY??0)<1.45)continue;
      if(segmentBox(a.x,a.z,dx,dz,bounds,.01)<1) return false;
    }
    return true;
  }
  canStand(x,z,radius=.3,floor=this.floor,from=null,actor=null,structureClearance=STRUCTURE_CLEARANCE){
    const cell=tileAt(x,z);if(!this.levels[floor].cells.has(key(cell.x,cell.z)))return false;
    const stairs=this.levels[floor].stairBarrier;
    const colliders=nearbyColliders(this.hospitals[floor].colliders,x,z,Math.max(radius,structureClearance));
    if(stairs&&bodyPenetration(x,z,radius,stairs)>.00001&&(!from||bodyPenetration(x,z,radius,stairs)>bodyPenetration(from.x,from.z,radius,stairs)+.000001))return false;
    for(const c of colliders){
      if(actor&&c.seatOwner===actor.id||!blocksBody(c))continue;
      const r=c.object||c.type==='wall'?Math.max(radius,structureClearance):radius;
      const depth=bodyPenetration(x,z,r,c);
      if(depth<=.00001)continue;
      const previous=from?bodyPenetration(from.x,from.z,r,c):0;
      if(previous>.00001&&depth<=previous+.000001)continue;
      return false;
    }
    return true;
  }
  nearStructure(pos,floor,radius=1.5){const list=this.hospitals?.[floor]?.colliders;if(!list)return false;for(const collider of nearbyColliders(list,pos.x,pos.z,radius)){const b=obstacleBounds(collider);if(blocksBody(b)&&circleOverlaps(pos.x,pos.z,radius,b))return true;}return false;}
  canMoveTo(x,z,structureClearance=STRUCTURE_CLEARANCE){
    if(!this.canStand(x,z,.3,this.floor,this.playerPos,null,structureClearance))return false;
    for(const n of this.crowdIndex?.nearby(this.playerPos,this.floor)||this.npcs){
      if(n.hiddenDormant||n.floor!==this.floor||n.dead||n.evacuated||n.lying||n.baby)continue;
      const next=Math.hypot(x-n.pos.x,z-n.pos.z),current=distance(this.playerPos,n.pos);
      if(next<.56&&next<current-.001){
        if(this.mission&&staffAvoidsPlayer(n))n.playerBumpUntil=this.mission.elapsed+.35;
        return false;
      }
    }
    return true;
  }
  npcCanMoveTo(n,x,z){
    if(this.objectives?.china?.patients?.canMoveTo(n,x,z)===false)return false;
    if(!this.canStand(x,z,.22,n.floor,n.pos,n))return false;
    const avoids=(p,r)=>Math.hypot(x-p.x,z-p.z)>=r||Math.hypot(x-p.x,z-p.z)>=distance(n.pos,p)-.001;
    if(n.floor===this.floor&&!avoids(this.playerPos,.56))return false;
    return (this.crowdIndex?.nearby(n.pos,n.floor)||this.npcs).every(other=>other===n||other.hiddenDormant||other.floor!==n.floor||other.dead||other.evacuated||other.lying||other.baby||avoids(other.pos,.48));
  }
  move(dx, dz, structureClearance=STRUCTURE_CLEARANCE) {
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / .12) || 1;
    for (let i = 0; i < steps; i++) {
      if (this.canMoveTo(this.playerPos.x + dx / steps, this.playerPos.z, structureClearance)) this.playerPos.x += dx / steps;
      if (this.canMoveTo(this.playerPos.x, this.playerPos.z + dz / steps, structureClearance)) this.playerPos.z += dz / steps;
    }
  }
  updatePlayer(dt,motionDt=dt) {
    syncStairFloors(this);
    if(advanceStairs(this,dt))return {moving:true,running:false};
    if(this.systems?.magnet)return {moving:false,running:false};
    if(this.mission.elapsed<(this.itchUntil||0)||this.securityResponse?.restraining){this.playerSpeed=0;this.player.animate(this.time,0,dt);this.player.poseActivity?.(this.securityResponse?.restraining?'restrained':'scratch',this.time,{blend:itchStrength((this.itchUntil||0)-this.mission.elapsed)});return {moving:false,running:false};}
    if (this.keys.has('ArrowLeft')) this.yaw += dt * 1.9; if (this.keys.has('ArrowRight')) this.yaw -= dt * 1.9;
    const f = ((this.phoneOpen&&!this.phoneCollapsed)||this.instrumentView)?0:this.touchInput.forward + Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - Number(this.keys.has('KeyS') || this.keys.has('ArrowDown'));
    const strafe = ((this.phoneOpen&&!this.phoneCollapsed)||this.instrumentView)?0:this.touchInput.strafe + Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA'));
    const moving = f !== 0 || strafe !== 0,office=this.objectives?.china;if(moving&&(office?.poisonAction||office?.mixingApproach))office.interact({type:'china-poison'});const coffeeBusy=!!(office?.poisonAction||office?.mixingApproach);this.cover?.update(dt,moving); this.crouched = !coffeeBusy&&(this.keys.has('KeyC')&&!this.keys.has('ShiftLeft')&&!this.keys.has('ShiftRight') || this.touchInput.crouch || this.touchInput.hide&&this.cover?.active?.kind!=='wall');
    const sprint=advanceSprint(this,{dt,moving,allowed:!this.crouched&&!this.aiming,requested:this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||this.touchInput.sprint});
    const {running}=sprint;Object.assign(this,sprint);

    const modifier = 1 + this.mission.save.upgrades.shoes * .08;
    if(this.smoking&&!isOutsideHospital(this.floor,this.playerPos)){this.setPhoneOpen(false);this.hooks.closePhone?.();}
    if(this.playerSeated){if(moving&&this.seatMotion.target)this.sit({});this.updateSeating(dt);return;}
    this.playerRunning=running;const speed = (running ? 5.5 : this.crouched ? 1.3 : this.aiming ? 1.85 : 3.35) * modifier * (this.impairment > 0 ? .53 : 1) * injurySpeed(this.playerInjury);
    const amount = Math.max(1,Math.hypot(f, strafe));
    const old = this.playerPos.clone();
    const dx=(Math.sin(this.yaw)*f-Math.cos(this.yaw)*strafe)*speed*motionDt/amount;
    const dz=(Math.cos(this.yaw)*f+Math.sin(this.yaw)*strafe)*speed*motionDt/amount;
    if(office?.mixingApproach&&!moving)office.moveToMixingPosition(dt);
    else {
      const stairs=dz<0&&Math.abs(dx)<-dz&&old.z+dz<=-17.38&&old.z>=-17.55&&this.levels[this.floor].stairLinks?.find(link=>Math.abs(old.x+dx-link.x)<.65);
      if(stairs&&beginStairs(this,stairs))return {moving:true,running:false};
      this.move(dx,dz);
    }
    const actual = this.playerPos.distanceTo(old) / Math.max(.001,motionDt);this.playerSpeed=actual;
    this.player.root.position.copy(this.playerPos); this.player.root.position.y=this.playerPos.y;
    const coffeeOffice=this.objectives?.china||this.covert?.advanced,mixing=coffeeOffice?.poisonAction||coffeeOffice?.action,cup=coffeeOffice?.cupPoint||coffeeOffice?.cup?.position;const desiredYaw = this.cover?.active?.normal?Math.atan2(this.cover.active.normal.x,this.cover.active.normal.z):mixing?mixingYaw(this.playerPos,cup):office?.mixingApproach?Math.atan2(office.mixingApproach.x-old.x,office.mixingApproach.z-old.z):this.aiming || !moving ? this.yaw : Math.atan2(Math.sin(this.yaw) * f - Math.cos(this.yaw) * strafe, Math.cos(this.yaw) * f + Math.sin(this.yaw) * strafe);
    this.player.root.rotation.y += Math.atan2(Math.sin(desiredYaw - this.player.root.rotation.y), Math.cos(desiredYaw - this.player.root.rotation.y)) * Math.min(1, dt * 12);
    const weaponReady = this.mission.weaponRequired&&(this.weaponDrawn || this.aiming || this.shotCooldown > 0);
    this.player.setAim?.(this.aiming||this.shotCooldown>0); const motion=this.player.animate(this.time, actual, dt,{running});this.crouchWeight=coffeeBusy?0:THREE.MathUtils.damp(this.crouchWeight||0,this.crouched?1:0,14,dt);if(this.crouchWeight>.001)this.player.poseCrouch?.(this.crouchWeight);this.cover?.pose();this.waitBreak?.update(!!this.phoneOpen&&(!this.phoneCollapsed||this.smoking),!!this.smoking,this.time); this.weapon.visible = weaponReady;
    if (weaponReady && this.player.hand) { this.player.root.updateMatrixWorld(true); const grip = this.player.hand.getWorldPosition(new THREE.Vector3()); this.player.root.worldToLocal(grip); this.weapon.position.copy(grip).add(new THREE.Vector3(0,0,.04)); }
    if(this.flashlight)this.player.poseTorch?.();this.playerGear?.update(this.mission.china?.disguised?{...this.mission.save,loadout:{...this.mission.save.loadout,mask:false}}:this.mission.save);if(this.objectives?.china?.handoverUntil>this.mission.elapsed)this.player.poseActivity?.('examine',this.time);
    this.visited.add(`${this.floor}:${key(tileAt(this.playerPos.x, this.playerPos.z).x, tileAt(this.playerPos.x, this.playerPos.z).z)}`);
    this.audio.update(dt, this.proximity(), this.systems?.alarmActive?.()??(this.mission.state === 'escape'&&(!this.mission.china||this.mission.policeAlert)), this.impairment > 0, actual > .1, running,motion?.footfalls);
    if (this.floor === 0 && (this.mission.targetDown||this.mission.type==='rescue'&&this.mission.patientReleased||this.mission.photoOnly&&this.mission.photos.length===3) && (this.levels[0].exits||[this.levels[0].exit]).some(exit=>distance(this.playerPos,exit)<1.9)) this.completeEscape(true);
    return { moving, running };
  }
  proximity() { const target = this.npcs.find(n => n.id === 'target'); return target && target.floor === this.floor && !target.dead ? clamp(1 - distance(this.playerPos, target.pos) / 24, 0, 1) : 0; }
  cameraObstacles(){
    const colliders=this.hospitals[this.floor].colliders;let cache=this.cameraObstacleCache;
    if(!cache||cache.colliders!==colliders||cache.count!==colliders.length){
      cache={colliders,count:colliders.length,obstacles:colliders.map(c=>c.object?.pivot?{...obstacleBounds(c),object:c.object}:obstacleBounds(c)),dynamic:[]};
      colliders.forEach((collider,index)=>{if(collider.object||collider.dynamic)cache.dynamic.push({collider,index});});
      cache.obstacles.push({minX:-100,maxX:100,minZ:-100,maxZ:100,minY:3.62,maxY:3.8},{minX:-100,maxX:100,minZ:-100,maxZ:100,minY:-.2,maxY:0});this.cameraObstacleCache=cache;
    }
    for(const {collider,index} of cache.dynamic){if(collider.object?.pivot)Object.assign(cache.obstacles[index],obstacleBounds(collider));else cache.obstacles[index]=obstacleBounds(collider);}
    if(this.stairViews?.size){
      const connected=cache.stairViews===this.stairViews ? cache.connected : [];
      if (cache.stairViews !== this.stairViews) {
        cache.stairViews = this.stairViews;
        cache.connected = connected;
        for (const [id, offset] of this.stairViews) {
          const hospital = this.hospitals[id], layout = this.levels[id];
          const walls = hospital.stairColliders;
          for (const collider of [...walls, ...(layout.stairCameraBounds || [])]) {
            const bounds = obstacleBounds(collider);
            connected.push({...bounds,object:collider.object,heightOffset:offset,minY:(bounds.minY ?? 0) + offset,maxY:(bounds.maxY ?? 3.6) + offset});
          }
        }
      }
      return connected;
    }
    return cache.obstacles;
  }
  updateCamera(dt, snap = false) {
    const aiming = this.aiming;this.camera.clearViewOffset();
    const zoom=this.cameraZoom||1;
    const back = (this.mobile ? (aiming ? 3.8 : this.mission?.state === 'escape' ? 5 : 4.8) : (aiming ? 1.7 : this.mission?.state === 'escape' ? 3.7 : 3.25))/zoom;
    const shoulder = this.mobile ? (aiming ? .85 : .95) : (aiming ? .65 : .62);
    const focus = this.playerPos.clone().add(new THREE.Vector3(0, this.crouched ? 1.2 : 1.6, 0));if(this.cover?.peeking)focus.add(this.cover.offset);
    const desired = focus.clone().add(new THREE.Vector3(-Math.sin(this.yaw) * back + Math.cos(this.yaw) * shoulder, this.mobile ? (aiming ? .12 : .25) : (aiming ? .18 : .72) - this.pitch * 2.5, -Math.cos(this.yaw) * back - Math.sin(this.yaw) * shoulder));
    if(snap||!Number.isFinite(this.cameraYaw)){this.cameraYaw=this.yaw;this.cameraBack=back;}
    else{this.cameraYaw+=Math.atan2(Math.sin(this.yaw-this.cameraYaw),Math.cos(this.yaw-this.cameraYaw))*(1-Math.exp(-dt*(aiming?28:12)));this.cameraBack+=(back-this.cameraBack)*(1-Math.exp(-dt*12));}
    const orbitYaw=this.cameraYaw,coverNormal=this.cover?.active?.kind==='wall'?this.cover.active.normal:null,side=coverNormal?shoulder*Math.tanh(5*(coverNormal.x*Math.cos(orbitYaw)-coverNormal.z*Math.sin(orbitYaw))):this.mobile?-shoulder:shoulder;
    const orbital=focus.clone().add(new THREE.Vector3(-Math.sin(orbitYaw)*this.cameraBack+Math.cos(orbitYaw)*side,desired.y-focus.y,-Math.cos(orbitYaw)*this.cameraBack-Math.sin(orbitYaw)*side));
    const openCeiling=isOutsideHospital(this.floor,this.playerPos)||this.stairTravel||inStairwell(this.levels?.[this.floor],this.playerPos);
    const obstacles=openCeiling?this.cameraObstacles().filter(c=>c.minY!==3.62):this.cameraObstacles();
    // In landscape the corners of the near plane reach past the camera centre.
    // Sweep enough clearance for the entire visible frame along perimeter walls.
    const halfHeight=this.camera.near*Math.tan(THREE.MathUtils.degToRad(this.camera.fov*.5));
    const clearance=Math.max(.2,halfHeight*Math.hypot(1,this.camera.aspect));
    const fraction=cameraFraction(focus,orbital,obstacles,clearance);
    // Contract immediately against geometry. Recover gently once space is clear.
    this.cameraClearance=snap?fraction:Math.min(fraction,(this.cameraClearance??fraction)+(1-Math.exp(-dt*6))*.12);
    this.camera.position.copy(focus).lerp(orbital,this.cameraClearance);
    const exit=snap?null:this.stairCameraExit;
    let blend=1;
    if(exit){
      exit.age+=dt;
      blend=THREE.MathUtils.smoothstep(exit.age,0,.42);
      this.camera.position.lerp(this.playerPos.clone().add(exit.offset),1-blend);
      this.camera.position.lerp(focus,1-cameraFraction(focus,this.camera.position,obstacles,clearance));
    }
    if(blend===1)this.stairCameraExit=null;
    const horizontal=Math.hypot(this.camera.position.x-focus.x,this.camera.position.z-focus.z);
    const scoped=aiming&&this.weaponKind==='sniper';
    const ahead=scoped?60:aiming?12:this.mobile?1.6:4;
    const lookHeight=focus.y-(this.mobile&&!aiming?.45:0);
    const look=focus.clone().setY(lookHeight+this.pitch*(this.mobile&&!aiming?2:ahead)).add(new THREE.Vector3(Math.sin(orbitYaw)*ahead+Math.cos(orbitYaw)*side,0,Math.cos(orbitYaw)*ahead-Math.sin(orbitYaw)*side));
    // Clearance changes the camera's position without changing its lens or
    // orientation. The old clearance-driven zoom warped the corridor on every
    // change in distance from a wall, door, window or other obstruction.
    look.sub(orbital).add(this.camera.position);
    if(this.phoneOpen&&!this.phoneCollapsed&&this.container.clientWidth>=600){const w=this.container.clientWidth,h=this.container.clientHeight;this.camera.setViewOffset(w,h,w*.22,0,w,h);}
    if(this.instrumentView&&this.objectives?.china){const view=this.objectives.china.trayView;const w=this.container.clientWidth,h=this.container.clientHeight;this.camera.setViewOffset(w,h,0,h*.26,w,h);this.camera.position.copy(view.position);this.camera.lookAt(view.target);this.camera.fov=46;this.camera.updateProjectionMatrix();this.player.root.visible=false;return;}
    this.camera.lookAt(look);
    if(exit&&blend<1)this.camera.quaternion.slerp(exit.orientation,1-blend);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, scoped?19:THREE.MathUtils.clamp((this.mobile ? (aiming ? 52 : 60) : (aiming ? 48 : 58))/Math.sqrt(zoom),36,82), Math.min(1, dt * 9)); this.camera.updateProjectionMatrix();
    this.updateTorch();
    this.rim.position.copy(focus).add(new THREE.Vector3(0, 1, 0));
    // Hide the avatar as a whole so proximity never overrides hidden glasses,
    // hair parts, or the player's accessory choices.
    this.player.root.visible=horizontal>1.1&&!scoped;
  }
  updateTorch(){
    // The selected light follows the held equipment, independent of the camera.
    const yaw=this.player.root.rotation.y,forward=this.lightDirection||=new THREE.Vector3();
    forward.set(Math.sin(yaw),0,Math.cos(yaw));
    if(this.flashlight&&this.playerGear?.torch)this.playerGear.torch.getWorldPosition(this.flash.position);else{this.flash.position.copy(this.playerPos).addScaledVector(forward,.24);this.flash.position.y=(this.crouched?1.2:1.55);}
    if(this.aiming){const ray=this.aimRay();this.flash.target.position.copy(ray.origin).addScaledVector(ray.direction,15);}
    else{forward.y=THREE.MathUtils.clamp(this.pitch,-.47,.5);forward.normalize();this.flash.target.position.copy(this.flash.position).addScaledVector(forward,15);}
  }
  routeNPC(n,goal){
    const nav=this.systems?.navigationFor?.(n.floor);
    if(nav){n.path=nav.smoothRoute(n.pos,goal);n.cursor=0;}
    else{n.path=findPath(this.navLayouts[n.floor],tileAt(n.pos.x,n.pos.z),tileAt(goal.x,goal.z));n.cursor=1;}
    if(n.path.length)n.wait=0;n.routeGoal={x:goal.x,z:goal.z};n.routeAt=this.mission.elapsed;n.blocked=0;if(!n.path.length)n.wait=Math.max(n.wait||0,.8);return n.path.length>0;
  }
  doorOnRoute(n){
    const doors=this.levels[n.floor].doors.filter(d=>d.pivot&&distance(n.pos,d)<3.3);
    if(!doors.length)return;
    const from={x:n.pos.x,y:1,z:n.pos.z},points=[];let length=0,last=from;
    for(let index=n.cursor;index<n.path.length&&length<5;index++){const point={...world(n.path[index].x,n.path[index].z),y:1};length+=distance(last,point);points.push([last,point]);last=point;}
    return doors.sort((a,b)=>distance(n.pos,a)-distance(n.pos,b)).find(d=>{
      const portal=obstacleBounds({object:d},{angle:0});return points.some(([a,b])=>segmentHit3D(a,b,portal,STRUCTURE_CLEARANCE)!==null);
    });
  }
  waitForDoor(n,dt){
    const door=this.doorOnRoute(n);if(!door||distance(n.pos,door)>2.6)return false;
    if(this.objectives?.china?.patients?.canUseDoor(n,door)===false)return true;
    if(!door.open&&this.objectives?.china?.patients?.canReachDoor(n,door)===false)return false;
    if(this.objectives?.china?.patients?.beforeOpen(n,door)===false)return true;
    if(door.locked){if(['doctor','nurse'].includes(n.role)&&n.room?.id===door.room)door.locked=false;else{n.path=[];n.wait=1.5;return true;}}
    if(!door.open&&door.manualClosed&&this.floor===n.floor&&distance(this.playerPos,door)<2.45)return true;
    if(!door.open)this.audio.sound('door');door.open=true;if(Math.abs(door.angle-door.openAngle)<=.025)return n.evacuating?false:queueAtDoor(this,n,door);
    // Wait beyond the swing rather than repeatedly walking into a closed leaf.
    const pivot=door.pivot.position,dx=n.pos.x-pivot.x,dz=n.pos.z-pivot.z,length=Math.hypot(dx,dz);
    if(length<2.3){const amount=Math.min(2*dt,2.32-length),axis=door.axis==='z'?'x':'z',side=Math.sign(n.pos[axis]-door[axis])||1;
      const directions=axis==='z'?[[0,side],[dx/Math.max(length,.01),dz/Math.max(length,.01)]]:[[side,0],[dx/Math.max(length,.01),dz/Math.max(length,.01)]];
      for(const [x,z] of directions){const nx=n.pos.x+x*amount,nz=n.pos.z+z*amount;if(this.npcCanMoveTo(n,nx,nz)){n.pos.x=nx;n.pos.z=nz;break;}}
    }
    return true;
  }
  updateNPCs(dt) {
    const mission = this.mission;this.crowdIndex=new CrowdIndex(this.npcs);
    this.targetThreat?.update();
    if(mission.result)return;
    if(this.camera){this.viewFrustum ||= new THREE.Frustum();this.viewMatrix ||= new THREE.Matrix4();this.npcSphere ||= new THREE.Sphere(new THREE.Vector3(),1.8);this.camera.updateMatrixWorld();this.viewMatrix.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);this.viewFrustum.setFromProjectionMatrix(this.viewMatrix);}
    for (const n of this.npcs) {
      if(n.hiddenDormant){n.visual.root.visible=false;n.movementSpeed=0;n.path=[];continue;}
      if(n.evacuated){n.visual.root.visible=false;n.movementSpeed=0;n.path=[];continue;}
      if(n.dead){updateBodyFall(n,dt,this);n.visual.root.visible=n.floor===this.floor&&distance(n.pos,this.playerPos)<45;continue;}
      const layout = this.navLayouts[n.floor]; const local = n.floor === this.floor; const d = local ? distance(this.playerPos, n.pos) : 100;
      n.visual.root.visible = local && d < 70;
      let speed = 0;
      const hostile=['police','security'].includes(n.role)&&!n.evacuating&&securityAlert(mission);
      n.wait -= dt;n.reaction=Math.max(0,(n.reaction||0)-dt);
      const directed=this.targetThreat?.prepare(n)||this.targetOffice?.prepare(n)||this.prepareOfficeYield(n)||this.escapeThreats?.prepare(n)||this.securityResponse?.prepare(n)||(n.panicUntil>mission.elapsed&&!n.evacuating&&!n.reporting&&!n.accompliceHeld)||this.systems?.prepareNPC(n);if(mission.result)return;
      if(!directed&&hostile && local && n.wait < 0) {
        this.routeNPC(n,this.playerPos);n.wait=.85;
      } else if (!directed && !hostile && !n.stationary && !n.activity && !n.reaction && n.cursor >= n.path.length && n.wait < 0) {
        const start = tileAt(n.pos.x, n.pos.z); let end;
        if (n.room && (n.id === 'target' || n.routine % 3 !== 2)) {
          const candidates = [...layout.cells.values()].filter(c => c.room === n.room.id);
          const candidate = candidates[Math.floor(mission.random() * candidates.length)]; end = candidate || start;
        } else {
          const spots = [[10, 6], [11, 14], [3, 10], [18, 11], [10, 19], [3, 5], [18, 17]]; const p = spots[Math.floor(mission.random() * spots.length)]; end = { x: p[0], z: p[1] };
        }
        this.routeNPC(n,world(end.x,end.z));n.wait=mission.random()*5+2;n.routine++;
      }
      const previousX=n.pos.x,previousZ=n.pos.z;
      if(n.path?.[n.cursor]&&!n.activity&&!n.reaction){const point=world(n.path[n.cursor].x,n.path[n.cursor].z),id=`${n.cursor}:${point.x}:${point.z}`,gap=distance(n.pos,point);if(n.progress?.id!==id||gap<n.progress.gap-.12)n.progress={id,gap,at:mission.elapsed};else if(mission.elapsed-n.progress.at>3.5){this.systems?.rerouteCrowd(n);n.passing=null;n.yieldUntil=mission.elapsed+.2;n.progress=null;}}

      const pressured=local&&d<2&&this.aiming&&this.weaponDrawn&&!!(n.complicity||n.wasHidden)&&
        (n.pos.x-this.playerPos.x)*Math.sin(this.yaw)+(n.pos.z-this.playerPos.z)*Math.cos(this.yaw)>d*.72&&
        this.lineOfSight(n.pos,this.playerPos,n.floor);
      const aside=local&&!hostile&&!n.targetFlee&&(pressured||n.playerSidestep||n.playerBumpUntil>mission.elapsed)&&stepAsideForPlayer(this,n,dt,pressured);
      let destination = aside || n.activity || n.reaction ? null : n.path[n.cursor];
      while(destination&&distance(n.pos,world(destination.x,destination.z))<.0001)destination=n.path[++n.cursor];
      if(destination&&this.waitForDoor(n,dt))destination=null;
      if (destination) {
        const p = world(destination.x, destination.z), dist = distance(n.pos, p);if(n.evacuating&&dist<.14){n.cursor++;continue;}
        const current = n.path[Math.max(0, n.cursor - 1)], door = layout.doorEdges.get(edgeKey(key(current.x, current.z), key(destination.x, destination.z)));
        if (door && !door.locked && distance(n.pos,door) < 2.6 && !(door.manualClosed&&local&&distance(this.playerPos,door)<2.45)&&this.objectives?.china?.patients?.beforeOpen(n,door)!==false) door.open = true;
        speed=n.evacuating?(n.blind?1.25:(n.evacSpeed||4)):n.reporting?4.1:hostile?mission.difficulty==='hard'?3.6:2.65:n.speed;
        if(speed>3.7&&this.nearStructure(n.pos,n.floor))speed=3.2;
        speed*=injurySpeed(n.injury);
        const step=Math.min(dist,(pressured?Math.max(speed,3.6):speed)*dt);
        if((n.evacuating||n.reporting?evacuationStep:crowdStep)(this,n,p,step,dt)){n.blocked=0;if(distance(n.pos,p)<.055)n.cursor++;}
        else{speed=0;n.blocked=(n.blocked||0)+dt;if(n.blocked>2.4){if(!this.systems?.rerouteCrowd(n)){n.path=[];n.wait=.5+(n.routine%3)*.12;}n.blocked=0;n.passing=null;if(n.recruit)n.recruit.nextRoute=mission.elapsed+.5;}}

      }
      if(Math.hypot(n.pos.x-previousX,n.pos.z-previousZ)>.001){const heading=Math.atan2(n.pos.x-previousX,n.pos.z-previousZ);n.visual.root.rotation.y+=Math.atan2(Math.sin(heading-n.visual.root.rotation.y),Math.cos(heading-n.visual.root.rotation.y))*Math.min(1,dt*10);}
      speed=Math.hypot(n.pos.x-previousX,n.pos.z-previousZ)/Math.max(dt,.001);n.movementSpeed=speed;
      if(this.npcSphere){this.npcSphere.center.copy(n.pos);this.npcSphere.center.y+=.9;}
      const inView=d<6||!this.viewFrustum||this.viewFrustum.intersectsSphere(this.npcSphere);n.visual.root.visible=local&&d<70&&inView;
      n.animationVisible=local&&d<70&&inView&&(d<30||this.time>=(n.nextDistantPose||0));
      if(n.animationVisible){n.nextDistantPose=this.time+.12;
        const poseDt=poseElapsed(n,this.time,dt);
        n.visual.animate(this.time + (n.routine || 0), speed, poseDt,{running:!!(n.evacuating||n.reporting||n.targetFlee||pressured)&&!n.blind&&speed>1.5});this.visitors?.animate(n,this.time,speed);
        if(n.recruit?.weapon?.visible&&n.visual.hand){this.contactGrip ||= new THREE.Vector3();n.visual.root.updateMatrixWorld(true);n.visual.hand.getWorldPosition(this.contactGrip);n.visual.root.worldToLocal(this.contactGrip);n.recruit.weapon.position.copy(this.contactGrip);n.recruit.weapon.position.z+=.04;}
      }
      if (local && n.role === 'security' && d < 5 && this.playerRunning && mission.state !== 'escape') mission.suspicion = Math.min(100, mission.suspicion + dt*(4/(1+(this.mission.save.upgrades.shoes||0)*.5)));
      if (n.role==='police' && local && d < .85 && this.lineOfSight(n.pos, this.playerPos)) this.captureTime += dt;
    }
    this.objectives?.china?.afterNPCMovement?.();if(mission.result)return;
    this.securityResponse?.update(dt);
    this.captureTime = Math.max(0, this.captureTime - dt * .3);
    if (this.captureTime > 1.1) { this.mission.finish(false, 'Security intercepted you before you reached safety.'); this.finish(); }
  }
  spawnPolice() {
    const candidates=[{x:-24,z:42},{x:24,z:42},{x:-21,z:39},{x:21,z:39}],entry=candidates.find(p=>this.canStand(p.x,p.z,.25,0)&&(this.floor!==0||!this.lineOfSight(this.playerPos,p,0)));if(!entry)return false;
    const visual=makePlayer(this.assets,'male',{skin:'#c89a78',hair:'#232b30'},'police');visual.root.position.set(entry.x,0,entry.z);this.scene.add(visual.root);
    const person={gender:'male',voiceRole:'police',voiceCountry:this.mission?.country?.id,voicePlayMode:storyVoiceMode(this.mission),voiceOrdinal:this.npcs.length};
    this.npcs.push({id:'police',role:'police',person,name:'Police response',floor:0,pos:visual.root.position,visual,path:[],cursor:0,wait:0,dead:false,speed:2.6});visual.root.visible=this.floor===0;this.policeSpawned=true;this.say('Police response team entering the west wing. All exits will be secured shortly.','SECURITY RESPONSE');return true;
  }

  requestDoor(d,open){
    d.open=open;d.manualClosed=!open;
    if(d.stairwell)d.closeAt=open?this.mission.elapsed+4:0;
    this.audio.sound('door');
  }
  doorCanSwingTo(d,angle,floor=this.floor){
    const start=d.angle??0,steps=Math.max(1,Math.ceil(Math.abs(angle-start)/.06));
    for(let step=1;step<=steps;step++){
      const nextAngle=start+(angle-start)*step/steps;
      if(floor===this.floor&&circleOverlapsDoor(this.playerPos.x,this.playerPos.z,STRUCTURE_CLEARANCE,d,nextAngle))return false;
      if(this.npcs.some(n=>n.floor===floor&&!n.dead&&!n.evacuated&&!n.lying&&!n.baby&&circleOverlapsDoor(n.pos.x,n.pos.z,STRUCTURE_CLEARANCE,d,nextAngle)))return false;
    }
    return true;
  }
  updateExterior(){
    const outside=isOutsideHospital(this.floor,this.playerPos),ground=this.hospitals?.[0]?.group,weather=ground?.userData.evening,story=!!weather?.story;
    updateEveningWeather(ground,outside,this.time,this.audio,{visible:story?this.floor===0:outside,age:story?this.mission.elapsed:null});updateNightSky(ground,outside,this.time,!!this.smoking,this);
    const age=weather?.age??Math.max(0,this.time-(weather?.began||0));
    if(story)storySkyColor(this.mission.country.id,age,this.scene.background);
    else{this.scene.background?.set?.(outside?'#070f20':'#182c3b');if(outside&&['india','venezuela','romania'].includes(this.mission.country.id))eveningColor(this.mission.country.id,age,this.scene.background);}
    if(this.scene.fog&&this.scene.background?.isColor)this.scene.fog.color.copy(this.scene.background);
  }
  updateEnvironment(dt) {
    for(const rotor of this.hospitals[this.floor]?.group.userData.fanRotors||[])rotor.rotation.y=this.time*1.4;
    if(!this.stairTravel && this.mission.elapsed>=(this.nextMirrorTrim||0)){trimMirrorMemory(this.hospitals,this.floor);this.nextMirrorTrim=this.mission.elapsed+1;}
    if(this.phoneOpen&&!canTakeBreak(this)){this.setPhoneOpen(false);this.hooks.closePhone?.();}
    this.updateExterior();
    for(const [floor,hospital] of (this.hospitals||[]).entries()){const lift=hospital.lift;if(!lift)continue;const current=floor===this.floor,player=current?this.playerPos:{x:999,z:999},inside=lift.departingDoctor?false:liftAutoClose(lift,dt,player,this.npcs,floor);if(current&&!inside&&this.playerPos.z>lift.faceZ+.5)lift.choosing=false;setLiftOpening(lift,THREE.MathUtils.damp(lift.amount,lift.open?1:0,5,dt));if(current&&inside&&lift.amount>.85&&!lift.choosing&&!lift.selectionUsed){lift.choosing=true;this.hooks.lift?.(floor);}}

    for(const entrance of this.hospitals?.[0]?.entrances||[]){
      const center=entrance.center||{x:1.5,z:34.5},near=p=>Math.abs(p.x-center.x)<4&&Math.abs(p.z-center.z)<3.7;
      const opened=entrance.open||entrance.transportUntil>this.mission.elapsed||this.arrivals?.crew?.visible&&near(this.arrivals.crew.position)||this.floor===0&&near(this.playerPos)||this.npcs.some(n=>n.floor===0&&!n.dead&&!n.evacuated&&!n.seated&&near(n.pos));
      updateEntrance(entrance,opened,dt);
    }
    this.blackout = Math.max(0, this.blackout - dt); this.impairment = Math.max(0, this.impairment - dt); this.coughCooldown -= dt;
    if (this.mission.elapsed > this.nextBlackout) { this.triggerBlackout(); this.nextBlackout = this.mission.elapsed + (this.mission.state==='escape'?35:210) + this.mission.random() * (this.mission.state==='escape'?25:120); }
    if (this.mission.elapsed > this.nextPA && this.mission.state !== 'escape') {
      const pages=[...patientPages(this.mission.country.id,this.mission.playMode),'Attention medical staff. Please return to your assigned departments. Your next consultation is waiting.'];this.say(pages[(this.paPageIndex||0)%pages.length]);this.paPageIndex=(this.paPageIndex||0)+1;
      this.nextPA = this.mission.elapsed + 95 + this.mission.random()*55;
    }
    if (this.mission.state === 'escape' && (!this.mission.china||this.mission.policeAlert) && this.mission.timer < 45 && !this.policeSpawned) this.spawnPolice();
    if (this.reloading > 0) { this.reloading -= dt; if (this.reloading <= 0) { const refill = Math.min(weaponInfo(this.mission.save,this.weaponKind).capacity-this.ammo,this.reserve); this.ammo += refill; this.reserve -= refill; this.reloading = 0; } }
    this.shotCooldown = Math.max(0, this.shotCooldown - dt); this.muzzle.intensity = Math.max(0, this.muzzle.intensity - dt * 100);
    for(const level of this.levels){
      for(const door of level.doors)this.updateDoor(door,dt,level.floor);
      const door=level.stairDoor;
      if(!door)continue;
      const nearPlayer=level.floor===this.floor&&distance(this.playerPos,door)<2.2;
      if(door.open&&door.closeAt<=this.mission.elapsed&&!nearPlayer)door.open=false;
      this.updateDoor(door,dt,level.floor);
    }
  }
  updateDoor(door,dt,floor){
    const angle=door.angle+clamp((door.open?door.openAngle:0)-door.angle,-1.4*dt,1.4*dt);
    if(angle!==door.angle&&this.doorCanSwingTo(door,angle,floor))door.angle=angle;
    door.pivot.rotation.y=door.angle;
  }
  updateLights() {
    const dark = this.blackout > 0, emergency = this.mission?.state === 'escape'&&(!this.mission.china||this.mission.policeAlert);
    const flicker = motionLighting(this.mission) ? this.life?.flickerLevel() ?? 1 : 1;
    const privateOffice = this.objectives?.china;
    const officeLightsOff = this.floor === 0 && privateOffice?.case.lightsOff;
    const steady = this.steadyLighting?.fixed && !dark && !officeLightsOff;
    this.steadyLighting?.update(steady, this.floor, this.life?.flicker?.fixture, flicker);
    const country = (this.mission?.country||this.menuCountry)?.id;
    this.ambient.intensity = dark ? .14 : ['america','england'].includes(country) ? 1.35 : country==='romania' ? 1.08 : .95; this.ambient.color.set(dark ? '#50647e' : '#d3e3f0'); this.rim.intensity = dark ? .3 : 2.5;
    this.materials.light.emissiveIntensity = dark ? .015 : 1.6;
    const lightAnchor = this.mission ? this.playerPos : this.camera.position;
    const near=this.nearestFixtures;near.clear();
    for(const fixture of this.hospitals[this.floor].fixtures){
      if(privateOffice?.case.lightsOff&&this.floor===0&&privateOffice.roomOf(fixture)===privateOffice.office.id)continue;
      near.add(fixture, fixture.distanceToSquared(lightAnchor));
    }
    this.localLights.forEach((light, i) => {
      light.position.copy(near.at(i) || this.playerPos); light.intensity = dark ? .05 : emergency && i % 3 === 0 ? 7 + Math.sin(this.time * 5) * 3 : 10;
      if(this.life?.flicker?.floor === this.floor && this.life.flicker.fixture.distanceTo(light.position)<.5) light.intensity*=steady ? 1 : flicker;
      light.color.set(emergency && i % 3 === 0 ? '#ef7373' : '#d5edff');
    });
    this.overhead.position.copy(near.at(0) || lightAnchor); this.overhead.target.position.copy(steady ? this.overhead.position : lightAnchor); this.overhead.target.position.y = 0; this.overhead.intensity = dark||privateOffice?.case.lightsOff&&this.floor===0&&privateOffice.roomOf(lightAnchor)===privateOffice.office.id ? 0 : 18*(this.life?.flicker?.fixture.distanceTo(this.overhead.position)<.5&&!steady?flicker:1);
    this.syncFlashlight();
    const beamDirection=this.lightDirection.copy(this.flash.target.position).sub(this.flash.position).normalize(); this.beam.position.copy(this.flash.position).addScaledVector(beamDirection,5);this.beam.quaternion.setFromUnitVectors(DOWN,beamDirection);
  }
  completeEscape(quiet=false) {if(this.covert?.advanced&&this.mission.covertDeath&&this.covert.advanced.seal.stage!=='secured'){if(!quiet)this.notify('Secure the target office before leaving.','guidance');return;} if (!this.mission?.result) { if(this.mission.targetDown&&!this.escapeThreats?.started)this.escapeThreats?.start(this.npcs.filter(n=>n.complicity&&!n.dead&&!['security','police'].includes(n.role)));  const result=this.mission.escape(this.objectives?.patientPresent());if(result)this.finish();else if(!quiet)this.notify(this.mission.type==='rescue'?'Bring the released patient to this entrance with you':this.mission.china?'Secure three video angles, stop both operating doctors, then leave':this.mission.type==='evidence'?'Collect all three evidence photographs before leaving':this.mission.playMode==='story'&&[...this.mission.requiredHiddenIds].some(id=>!this.mission.eliminatedIds.has(id))?(this.npcs.some(n=>n.role==='security'&&!n.dead&&!n.evacuated)?'Security is responding · exit not cleared':this.mission.save.settings.helpfulGuidance?'Search for hidden accomplices before leaving':'Required objectives are incomplete'):'Your assigned target is still active'); } }
  collapsePlayer(){if(this.playerCollapse)return;this.playerCollapse={visual:this.player,pos:this.player.root.position,floor:this.floor,path:[],dead:true};beginBodyFall(this.playerCollapse,this);}
  finish() { const result=this.mission?.result;if(!result||this.deliveredResult===result)return;this.pause(true);if(!result.success&&this.failureSoundResult!==result){this.failureSoundResult=result;this.audio?.failureCue?.();}if(this.playerCollapse&&!this.playerCollapse.bodyFall?.settled)return;this.deliveredResult=result;this.hooks.result?.(result); }
  emitHUD() {
    if (!this.mission) return;
    const i = this.nearestInteractable(), cell = this.levels[this.floor].cells.get(key(tileAt(this.playerPos.x, this.playerPos.z).x, tileAt(this.playerPos.x, this.playerPos.z).z));
    const room = this.levels[this.floor].rooms.find(r => r.id === cell?.room);
    const objective = this.systems?.escapeObjective?.() || (this.mission.policeAlert&&!this.mission.targetDown?'Police alerted · eliminate the assigned target, then escape':null) || this.covert?.objective() || this.objectives?.hud().label || (this.mission.state==='covert-escape'?'Leave quietly through the ground-floor glass exit':this.mission.state === 'escape' ? (this.mission.type==='standard'&&!this.mission.targetDown?'Police alerted · eliminate the assigned target, then escape':'Return to the main entrance') : this.mission.identified ? 'Eliminate the confirmed target' : this.mission.clues.length ? `Investigate ${this.mission.target.room.name}` : 'Find the staff directory');
    const prompt = !i ? null : { type: i.type, text:i.type==='seat'?i.label:['mission-key','release-patient','photo-subject'].includes(i.type)?i.label:i.type==='npc'&&i.npc.basementKeyCarrier&&!this.mission.keys.includes('basement')?'Distract / Talk · basement-key security guard':i.type==='npc'&&i.npc.keyCarrier&&!this.mission.keys.includes('theatre')?'Lift theatre key · crouch behind maintenance clinician': i.type === 'door' ? this.objectives?.china?.doorPrompt(i.door)||`${i.door.locked?'Unlock':i.door.open ? 'Close' : 'Open'} · ${i.label}` : i.type === 'npc' ? i.npc.recruit ? this.incidents?.prompt(i.npc) || 'Talk' : i.npc.role === 'patient' ? 'Patient · protected' : 'Inspect badge' : i.label };
    this.hooks.hud?.({ itchSeconds:Math.max(0,Math.ceil((this.itchUntil||0)-this.mission.elapsed)),spitWarning:this.patientDetails?.spitWarningUntil>this.mission.elapsed,outside:isOutsideHospital(this.floor,this.playerPos),smoking:!!this.smoking, state: this.mission.state, objective, location: room?.name || (this.playerPos.z > 26 ? 'Main atrium' : this.playerPos.x < -6 ? 'West passage' : this.playerPos.x > 9 ? 'East passage' : 'Central concourse'), floor: this.floor,floorIds:missionFloorIds(this.mission.round),basementReady:this.canTravelToFloor(3),securityChase:!!this.mission.policeAlert||securityAlert(this.mission), x: this.playerPos.x, z: this.playerPos.z, yaw: this.yaw, timer: this.mission.timer, elapsed: this.mission.elapsed, stamina:this.stamina/(this.maxStamina||100)*100,sprintEnabled:this.touchInput.sprint,hiding:!!this.touchInput.hide,health:this.securityResponse?.health,injury:injuryLabel(this.playerInjury),sprintExhausted:this.sprintExhausted,weaponName:this.mission.photoOnly?'EVIDENCE CAMERA':weaponInfo(this.mission.save,this.weaponKind).name,weaponKind:this.weaponKind,weaponDrawn:this.weaponDrawn,scoped:this.aiming&&this.weaponKind==='sniper',masked:!!this.mission.china?.disguised||!!(hasMask(this.mission.save)&&this.mission.save.loadout.mask),hasMask:hasMask(this.mission.save),reports:this.systems?.reports()||[],threats:this.escapeThreats?.tracking()||[],level:this.mission.round,bonus:this.mission.accompliceBonus?.()??(this.mission.accompliceKills||0)*STAFF_BONUS,evacuated:this.npcs.filter(n=>n.evacuated).length,magnet:!!this.systems?.magnet,suspicion: this.mission.suspicion, flashlight: this.flashlight,flashlightBrightness:this.settings.flashlightBrightness||1, blackout: this.blackout, impairment: this.impairment, impairmentStrength: recoveryStrength(this.impairment,this.impairmentTotal), exposureSource:this.exposureSource, dialogues:this.life?.dialogueHUD()||[],assignment:this.objectives?.hud(),antidotes:this.antidotes?.hud()||[],extras:this.extras?.hud(),country:this.mission.country,appointment:this.life?.appointmentHUD()||null,covert:this.covert?.hud()||null,contact:this.incidents?.hud()||null,cameraZoom:this.cameraZoom, aiming: this.aiming, ammo: this.ammo, reserve: this.reserve, reloading: this.reloading > 0, prompt, proximity: this.proximity(), cover:!!this.cover?.active,peeking:!!this.cover?.peeking,coverKind:this.cover?.active?.kind,crouched: this.crouched, targetConfirmed: this.mission.identified, clues: this.mission.clues.length });
  }
  frame(timestamp){
    if(this.disposed||this.starting||this.contextLost||this.runtimeFailed||document.hidden)return;
    try{this.renderFrame(timestamp);}catch(error){this.runtimeFailed=true;this.pause(true);this.hooks.fatal?.(error);}
  }
  renderFrame(timestamp) {
    if(this.disposed||document.hidden)return;
    const frameAt=Number.isFinite(timestamp)?timestamp:performance.now(),limit=this.presentationOnly?30:this.mission?(this.paused?15:this.mobile?60:Infinity):30;
    const phase=framePhase(this.lastFrameAt,frameAt,limit);if(phase===null)return;
    this.lastFrameAt=phase;
    if(frameAt>=(this.nextViewportCheck||0)){this.syncViewport();this.nextViewportCheck=frameAt+200;}
    const dt = Math.min(this.clock.getDelta(), .25); this.time += dt;this.performance.frames++;const now=performance.now();if(now-this.performance.last>1000){this.performance.fps=this.performance.frames*1000/(now-this.performance.last);this.performance.frames=0;this.performance.last=now;}
    if(this.presentationOnly){if(this.storyMusic)this.audio.update(dt,0,false,false,false,false);return;}
    if(this.playerCollapse&&this.mission?.result&&!this.playerCollapse.bodyFall?.settled){updateBodyFall(this.playerCollapse,dt,this);this.playerPos.copy(this.player.root.position);if(this.playerCollapse.bodyFall.settled)this.finish();}
    if (this.mission && !this.paused && !this.mission.result) {
      this.mission.tick(dt); if (this.mission.result) {this.finish();return;}
      else {
        const mission=this.mission;
        // Ordinary 15–60 fps input keeps the authored speed. A blocked
        // renderer must not replay the stall as one long movement step.
        const motionDt=Math.min(dt,.075,this.moveInputAt===undefined?dt:Math.max(0,(now-this.moveInputAt)/1000));
        this.updatePlayer(dt,motionDt);if(this.mission!==mission||mission.result)return;
        if(this.introPending&&mission.elapsed>1.2){this.introPending=false;this.say('Attention medical staff. Please return to your assigned departments. Your next consultation is waiting.','PUBLIC ADDRESS');}
        for(const system of [this.incidents,this.objectives,this.covert,this.extras,this.systems,this.escapeThreats,this.arrivals]){system?.update(dt);if(this.mission!==mission||mission.result)return;}
        this.updateNPCs(dt);if(this.mission!==mission||mission.result)return;
        this.life?.update(dt);this.objectives?.china?.patients?.pose();this.securityResponse?.pose();this.escapeThreats?.pose();this.objectives?.china?.syncCupGrip();this.covert?.syncCupGrip();this.objectives?.rescue?.pose();this.patientDetails?.update(dt);this.antidotes?.update();this.incidents?.pose();this.objectives?.china?.mixing?.update(!!this.objectives.china.poisonAction);this.combat?.pose();this.updateEnvironment(dt);this.updateCamera(dt);
        if(this.touchInput.shot){const aimRay=this.queuedTouchRay;this.touchInput.shot=false;this.queuedTouchRay=null;this.shoot({touch:true,aimRay});if(this.mission!==mission||mission.result)return;}
      }
      this.hudClock += dt; if (this.hudClock > .07) { this.emitHUD(); this.hudClock = 0; }
    } else if (!this.mission) {
      this.menuTime += dt;if(this.storyMusic)this.audio.update(dt,0,false,false,false,false); this.camera.position.set(.3 + Math.sin(this.menuTime * .06) * .3, 1.72, 22); this.camera.lookAt(.2, 1.6, -10);
    }
    this.updateLights();
    for (let i = this.effects.length - 1; i >= 0; i--) { const e = this.effects[i]; e.life -= dt; if (e.life <= 0) { this.scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); this.effects.splice(i, 1); } }
    this.renderScene();
    if(this.renderBudget&&this.mission&&!this.paused&&!this.stairTravel&&!this.stairCameraExit&&adaptRenderScale(this.renderBudget,dt))this.resize();
    if (this.stairTravel && !this.paused) warmStairLanding(this);
    this.releaseStairGraphics();
    if(!this.paused)this.objectives?.china?.recorder.capture(frameAt);
  }
  releaseStairGraphics() {
    const pending = this.floorRelease;
    if (!pending || this.stairCameraExit || this.time < pending.readyAt) return;
    if (pending.group.visible) {
      this.floorRelease = null;
      return;
    }
    pending.resources ??= hiddenFloorResources(pending.group, this.scene);
    const start = performance.now();
    do {
      const resource = pending.resources.next();
      if (resource.done) {
        this.floorRelease = null;
        return;
      }
      resource.value.dispose();
    } while (performance.now() - start < 1.5);
  }
  setTouchMove(forward,strafe){if(this.paused)return;if((forward||strafe)&&!this.touchInput.forward&&!this.touchInput.strafe)this.moveInputAt=performance.now();this.touchInput.forward=clamp(forward,-1,1);this.touchInput.strafe=clamp(strafe,-1,1);this.inputEvents.move++;}
  zoomTouch(ratio){if(!this.paused)this.cameraZoom=cameraZoom(this.cameraZoom,ratio);}
  lookTouch(dx,dy){if(this.paused)return;this.yaw-=clamp(dx,-60,60)*.0032*this.settings.sensitivity*(this.aiming?.48:1);this.pitch=clamp(this.pitch-clamp(dy,-60,60)*.0016*this.settings.sensitivity*(this.aiming?.48:1),-.2,.7);this.inputEvents.look++;}
  aimRay() {
    // Raycasting must use the same camera transform as the rendered crosshair.
    this.camera.updateMatrixWorld(true);
    const raycaster = new THREE.Raycaster();
    const canvas=this.renderer?.domElement?.getBoundingClientRect();
    const crosshair=this.container?.parentElement?.querySelector('.reticle')?.getBoundingClientRect();
    const point=canvas?.width&&canvas.height&&crosshair?new THREE.Vector2(((crosshair.left+crosshair.width/2-canvas.left)/canvas.width)*2-1,1-((crosshair.top+crosshair.height/2-canvas.top)/canvas.height)*2):new THREE.Vector2(0,0);
    raycaster.setFromCamera(point,this.camera);
    return raycaster.ray.clone();
  }
  requestTouchShot(){if(this.paused)return;this.queuedTouchRay=this.aimRay();this.touchInput.shot=true;this.inputEvents.shot++;}
  resetTouch(){this.touchInput=createTouchInput();if(typeof this.liftRunState==='boolean')this.touchInput.sprint=this.liftRunState;this.queuedTouchRay=null;}
  portrait(person, role = 'doctor',options={}) { return renderPortrait(this.renderer, this.assets, person, role,options); }
  dispose() {
    if(this.disposed)return;this.disposed=true;this.startGeneration++;this.startTask?.cancel();this.assetsController?.abort();
    this.resizeObserver?.disconnect();window.visualViewport?.removeEventListener('resize',this.handlers?.resize);
    this.renderer?.setAnimationLoop(null);
    for (const [name, fn] of Object.entries(this.handlers || {})) {
      eventTarget(name, this.renderer.domElement).removeEventListener(name, fn);
    }
    this.handlers = {};
    this.steadyLighting?.dispose();this.steadyLighting=null;this.waitBreak?.dispose();this.audio?.dispose();this.clearEffects();this.weapon?.removeFromParent();disposeObjectResources(this.weapon);this.playerGear?.dispose();this.clearNPCs();
    this.player?.root.removeFromParent();this.player?.dispose?.();
    // Wall raycast meshes are deliberately detached from the rendered scene.
    for(const hospital of this.hospitals)hospital.disposeProps?.();
    for(const hospital of this.hospitals)for(const wall of hospital.wallMeshes||[])disposeObjectResources(wall);
    disposeObjectResources(this.scene,{textures:true});disposeCharacterAssets(this.assets,this.renderer);releasePrimitiveBuffers();
    this.interiorStyle?.dispose();if(this.defaultMaterials&&this.defaultMaterials!==this.materials){for(const mat of Object.values(this.defaultMaterials)){mat.map?.dispose();mat.dispose();}}this.interiorStyle=null;this.defaultMaterials=null;this.scene.clear();this.hospitals=[];this.levels=[];this.navLayouts=[];this.nearestFixtures=null;this.assets=null;this.assetsPromise=null;this.cameraObstacleCache=null;this.floorRelease=null;this.player=null;this.weapon=null;this.playerGear=null;this.mission=null;this.systems=null;this.hooks={};
    this.smoothing?.dispose();this.smoothing=null;this.renderer?.renderLists?.dispose();this.renderer?.dispose();this.renderer?.forceContextLoss();this.renderer?.domElement.remove();
  }
}
