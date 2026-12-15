<script setup>
import {clockText} from './game/time-format.js';
import {evidenceLabel} from './game/campaign-locations.js';
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, shallowRef, nextTick } from 'vue';
import { ArrowRight, ArrowUpRight, ArrowDown, Plus, Flashlight, Map, BookOpen, Crosshair, Volume2, VolumeX, Settings2, X, Check, ChevronRight, Shield, Footprints, Wind, CircleHelp, Pause, RotateCcw, Radio, AlertTriangle, Coins, Power, Maximize, UserRound, DoorOpen, Clock, Eye, Target, HeartPulse, Headphones, Smartphone } from 'lucide-vue-next';
import {TimerScope} from './game/lifetime.js';
import { GameEngine } from './game/engine.js';
import { Mission, readSave, writeSave, purchase, upgradePrice, upgradeLevel, UPGRADE_INFO } from './game/mission.js';
import { portrait } from './game/assets.js';
import TouchControls from './mobile/TouchControls.vue';
import { startCameraDiagnostics } from './mobile/camera-diagnostics.js';
import {installPageZoomRecovery} from './mobile/page-zoom.js';
import { installGameGestureGuard } from './mobile/gesture-guard.js';
import {native,platform,touchDevice,initializeNative,nativeFeedback} from './mobile/platform.js';
import { App as NativeApp } from '@capacitor/app';
import './mobile/mobile.css';
import MapView from './MapView.vue';
import StoryIntro from './StoryIntro.vue';
import MissionLoading from './MissionLoading.vue';
import PhoneMusic from './PhoneMusic.vue';
import HudNotices from './HudNotices.vue';
import AssignmentBrief from './AssignmentBrief.vue';
import InfiltrationHUD from './InfiltrationHUD.vue';
import {AudioOutput} from './game/audio-output.js';
import {GraphicsStartupError,interruptedStartup,markPendingStartup,yieldToBrowser} from './game/startup.js';
import CharacterStudio from './CharacterStudio.vue';
import {ALL_FLOORS as FLOORS,ALL_FLOOR_CODES as FLOOR_CODES,FLOOR_THEMES} from './game/layout.js';
import {CHARACTERS,defaultAppearance,profileFor,selectCharacter,weaponInfo,hasMask} from './game/loadout.js';
import {STORY_SOURCES,STORY_NOTICE} from './game/stories.js';
import {prepareAssignment,markIntroSeen,selectAssignmentType} from './game/assignment.js';
import {assignmentType,TYPE_LABELS,ASSIGNMENT_TYPES} from './game/assignment-types.js';
import './missions-v4.css';
import './revision-2.4.css';
import './revision-2.5.css';
import {evidenceEnding,rescueEnding} from './game/evidence-ending.js';
import {RECRUIT_DIALOGUE} from './game/life-rules.js';
import './hospital-v3.css';
import {assetUrl} from './game/asset-url.js';
import './expansion.css';
import './revision-2.7.css';
import {HOSPITAL_NAME} from './game/branding.js';
import TravelSequence from './TravelSequence.vue';
import {COUNTRIES,DEFAULT_HOSPITAL,countryFor,campaignProgress,campaignLevel,unlockedCountries,storyCountries,STORY_EXPLORATION_UNLOCKED,setPlayMode,nextFlight,pendingFlight} from './game/international.js';
import './revision-2.8.css';
import RewardCoins from './RewardCoins.vue';
import './revision-2.9.css';
import './revision-3.0.css';
import './revision-3.16.css';
import {prepareStory,prepareEarth} from './game/media-preload.js';
import {lookFor,rememberCharacter} from './game/loadout.js';
import {FREEPLAY_DIFFICULTIES,difficultyAvailable,effectiveDifficulty} from './game/progression.js';
import {MenuMusic} from './game/menu-music.js';
const props = defineProps({creatorAccess:Boolean});
const exploreStory = STORY_EXPLORATION_UNLOCKED || props.creatorAccess;
const viewport = ref(null), screen = ref('menu'), overlay = ref(null), ready = ref(false), loading = ref(false), error = ref(null), locked = ref(false);
const preparation=reactive({label:'Preparing your assignment',progress:0,detail:''}),assetStatus=ref('Downloading character files'),assetError=ref(null);let launchSerial=0,portraitSerial=0;
const isTouch=ref(touchDevice());let nativeCleanup=()=>{};
let removeGestureGuard=()=>{};let removePageZoomRecovery=()=>{};
let stopCameraDiagnostics=()=>{};
let engine,earlyStartupEngine,appDisposed=false,debugBridge,diagnosticGetter;const feedbackTimers=new TimerScope();
const save = reactive(readSave(localStorage,{exploreStory}));if(isTouch.value&&!localStorage.getItem('ktd-northline-v1'))save.settings.quality='balanced';
const instrumentOpen=ref(false),graphicsInterrupted=ref(false);
function closeInstruments(){if(instrumentOpen.value){engine?.objectives?.china?.closeInstruments();instrumentOpen.value=false;}}
const phoneOpen=ref(false),phoneCollapsed=ref(false),checklistExpanded=ref(true);
function closePhone(){if(!phoneOpen.value&&!engine?.phoneOpen)return;phoneOpen.value=false;phoneCollapsed.value=false;engine?.setPhoneOpen(false);}
function openPhone(){if(engine?.setPhoneOpen(true)){phoneOpen.value=true;phoneCollapsed.value=false;}}
function collapsePhone(value){phoneCollapsed.value=!!value;engine?.setPhoneCollapsed(value);}
function phonePlaying(value){if(engine)engine.audio.phoneMusic=!!value;}
watch([screen,overlay],()=>{if(screen.value!=='game'||overlay.value){closePhone();closeInstruments();}});
const audioOutput=new AudioOutput();
const menuMusic=new MenuMusic(save.settings,audioOutput);const menuSound=ref(false);
function enableMenuSound(){menuMusic.unlock();if(menuMusic.ctx){menuMusic.ctx.onstatechange=()=>{if(!appDisposed)menuSound.value=menuMusic.ctx?.state==='running';};menuSound.value=menuMusic.ctx.state==='running';}}
function menuGesture(){if(screen.value==='menu')enableMenuSound();else if(screen.value==='game'&&!overlay.value&&!loading.value&&engine?.audio.ctx?.state==='suspended')engine.audio.pause(false);}
function menuVisibility(){menuMusic.sync();}
watch(screen,value=>{menuMusic.setActive(value==='menu');if(engine)engine.presentationOnly=['travel','story','ending','loading','startup-error','results'].includes(value);});
const hud = reactive({ state: 'investigate', location: 'Main atrium', floor: 0, x: 3, z: 30, yaw: Math.PI, timer: 0, stamina: 100, suspicion: 0, flashlight: false, blackout: 0, impairment: 0, aiming: false, ammo: 6, reserve: 30, prompt: null, clues: 0 });
const selectedLiftFloor=ref(null);let liftSelectionFrame=null;
const mission = shallowRef(null), result = ref(null), toast = ref(null), announcement = ref(null), clue = ref(null), badge = ref(null), mapFloor = ref(0), shotFlash = ref(false), hit = ref(false), soundCaption = ref(null);
const assignmentPortrait = ref(null);
const characterPortraits = reactive({ male: null, female: null,custom:null });
const keyGuard=shallowRef(null);
function guardChoice(action){const n=keyGuard.value;closeOverlay();if(action==='talk')engine.objectives.distractGuard(n);else if(action==='snatch')engine.objectives.snatchBasement(n);engine.emitHUD();}
const contactDialog=ref(null);
// Overlay data can contain a complete actor rig. Release it on every exit,
// including a mission restart or a direct transition to a different overlay.
watch(overlay, current => {
  if (current !== 'key-guard') keyGuard.value = null;
  if (current !== 'contact') contactDialog.value = null;
  if (current !== 'badge') badge.value = null;
  if (current !== 'clue') clue.value = null;
});
const contactLines=computed(()=>{const d=contactDialog.value;if(!d)return [];if(d.stage==='invite')return [{speaker:d.name,text:RECRUIT_DIALOGUE.invite}];if(d.stage==='offer')return [{speaker:d.name,text:RECRUIT_DIALOGUE.question},{speaker:character.value,text:RECRUIT_DIALOGUE.offer,player:true}];return [{speaker:d.name,text:d.stage==='refused'?RECRUIT_DIALOGUE.reject:RECRUIT_DIALOGUE.accept}];});
function playContactLine(){const line=contactLines.value[contactDialog.value?.index||0];if(line)engine?.incidents?.speakRecruit(line.text,line.player?'player':'contact');}
function openContact(data){feedbackTimers.cancel('contact-refusal');contactDialog.value={...data,index:0};openOverlay('contact');engine.audio.pause(false);playContactLine();}
function nextContactLine(){contactDialog.value.index++;playContactLine();}
function contactChoice(choice){if(!engine.incidents.choose(choice)){notification({text:'Find an empty room and stay close to your contact.',kind:'info'});return;}if(choice==='handover'){contactDialog.value.stage='armed';contactDialog.value.index=0;}else if(choice==='recruit'){contactDialog.value.stage=engine.incidents.contact.recruit.state==='refused'?'refused':'accepted';contactDialog.value.index=0;playContactLine();if(contactDialog.value.stage==='refused'){const conversation=contactDialog.value;feedbackTimers.after('contact-refusal',6500,()=>{if(overlay.value==='contact'&&contactDialog.value===conversation)closeOverlay();});}}else{engine.incidents.speakRecruit(choice==='escort'?RECRUIT_DIALOGUE.escort:RECRUIT_DIALOGUE.dismiss,'player');closeOverlay();}}
function syncCharacterPortraits(){
  if(!engine?.ready)return;const serial=++portraitSerial;
  CHARACTERS.forEach((c,i)=>feedbackTimers.after('portrait-'+c.id,100+i*150,()=>{
    if(appDisposed||serial!==portraitSerial||loading.value)return;
    const profile=menuProfile(c.id);
    try{characterPortraits[c.id]=engine.portrait(profile,'civilian',{matchDefaultOutfit:true});}catch{characterPortraits[c.id]=portrait(profile);}
  }));
}
const character=computed(()=>profileFor(save).name);const activeStory=ref(null);
const currentCountry=computed(()=>countryFor(save)),campaignDone=computed(()=>campaignProgress(save)>=10),availableCountries=computed(()=>unlockedCountries(save)),selectableCountries=computed(()=>save.playMode==='story'?storyCountries(save,exploreStory):availableCountries.value);
const previewCountry=shallowRef(DEFAULT_HOSPITAL);
watch([screen,previewCountry],([view,country])=>{
  if(view==='menu')engine?.showMenuHospital(country).catch(()=>{});
},{flush:'post'});
const flight=ref(null),automaticFlight=ref(false);
function queueAutomaticFlight(){feedbackTimers.cancel('auto-flight');if(automaticFlight.value&&screen.value==='results'&&!overlay.value)feedbackTimers.after('auto-flight',900,()=>{if(screen.value==='results'&&!overlay.value)nextMission();});}
function rewardComplete(){automaticFlight.value=!!nextFlight(result.value,save);queueAutomaticFlight();}
watch(overlay,queueAutomaticFlight);
function chooseMode(mode,id){
  if(!setPlayMode(save,mode,id,exploreStory))return;
  previewCountry.value=id?countryFor(save):DEFAULT_HOSPITAL;
  if(mode==='freestyle')save.settings.difficulty=effectiveDifficulty(save);
  persist();
  overlay.value=null;
}
function beginFlight(route){if(screen.value==='travel')return;automaticFlight.value=false;feedbackTimers.cancel('auto-flight');if(engine){engine.stop();engine.storyMusic=true;engine.audio.start().catch(()=>{});}overlay.value=null;flight.value=route;screen.value='travel';}
function nextMission(){if(loading.value||['travel','story','ending'].includes(screen.value))return;automaticFlight.value=false;feedbackTimers.cancel('auto-flight');const route=nextFlight(result.value,save);if(route&&!save.pendingTravel)save.pendingTravel={from:route.from.id,to:route.to.id};if(result.value?.success&&result.value.playMode==='story'&&campaignDone.value&&!save.storyReplayId&&!save.pendingTravel){openOverlay('campaign');return;}startMission();}
function finishFlight(){if(screen.value!=='travel')return;const destination=flight.value?.to;if(destination){save.storyReplayId=destination.id;save.countryId=destination.id;save.activeAssignment=null;}flight.value=null;save.pendingTravel=null;persist();screen.value='results';startMission();}
const nextAssignment=computed(()=>assignmentType(save));
watch([ready,currentCountry,nextAssignment],()=>{if(ready.value){prepareStory(prepareAssignment(save).story).catch(()=>{});prepareEarth().catch(()=>{});}},{immediate:true});
function chooseAssignment(type){if(save.playMode!=='freestyle')return;const switching=screen.value==='game';if(!ASSIGNMENT_TYPES.includes(type))return;if(switching){mission.value?.finish(false,'A different assignment was selected.');engine?.stop();}selectAssignmentType(save,type);prepareAssignment(save);persist();overlay.value=null;if(switching)startMission();}
const freeplayDifficulties=computed(()=>FREEPLAY_DIFFICULTIES.map(d=>({...d,available:difficultyAvailable(save,d.id)})));
const menuProfile=id=>profileFor({...save,character:id,appearance:lookFor(save,id)});
const selectedProfile=computed(()=>profileFor(save));
function chooseCharacter(id){selectCharacter(save,id);persist();}
function loadoutChanged(){rememberCharacter(save);persist();engine?.refreshLoadout();}
function activatePrompt(event){if(event.type==='click'&&event.detail!==0||event.type==='pointerup'&&event.button!==0)return;engine?.interact();}
function cancelLiftSelection(){if(liftSelectionFrame!==null)cancelAnimationFrame(liftSelectionFrame);liftSelectionFrame=null;selectedLiftFloor.value=null;}
function useLift(floor){
 if(selectedLiftFloor.value!==null||floor===hud.floor||!engine?.canTravelToFloor(floor))return;
 selectedLiftFloor.value=floor;const current=engine.mission;
 // Let the existing lighter selected-floor style paint before changing scene.
 liftSelectionFrame=requestAnimationFrame(()=>{liftSelectionFrame=requestAnimationFrame(()=>{liftSelectionFrame=null;if(overlay.value!=='lift'||engine.mission!==current)return;const moved=engine.travelToFloor(floor);if(moved)closeOverlay();else selectedLiftFloor.value=null;});});
}
const countdown=computed(()=>clockText(hud.timer,true,2));
const duration=s=>clockText(s);
const objectiveNumber = computed(() => hud.state === 'escape' ? '03' : hud.targetConfirmed ? '02' : '01');
const persist = () => writeSave(localStorage, save);
function notification(value) { toast.value = value; feedbackTimers.after('toast',5500,()=>toast.value=null); }
function openOverlay(name) { cancelLiftSelection();closeInstruments(); overlay.value = name; engine?.pause(true,{preserveRun:name==='lift'}); if (name === 'map') mapFloor.value = hud.floor; }
function closeOverlay() { const wasLift=overlay.value==='lift';cancelLiftSelection();feedbackTimers.cancel('contact-refusal');if(overlay.value==='characters')syncCharacterPortraits();overlay.value = null; clue.value = null; badge.value = null; if (screen.value === 'game') engine?.pause(false,{preserveRun:wasLift}); else if(['story','ending'].includes(screen.value)) engine?.audio.pause(false); }
function pause() { if (screen.value !== 'game' || loading.value) return; if (overlay.value) closeOverlay(); else openOverlay('pause'); }
function startMission(){
  if(loading.value||screen.value==='story')return;if(save.playMode==='story'&&campaignDone.value&&!save.storyReplayId&&!save.pendingTravel){openOverlay('campaign');return;}
  const route=pendingFlight(save);if(route){beginFlight(route);return;}if(save.pendingTravel){save.pendingTravel=null;persist();}
  const assignment=prepareAssignment(save);activeStory.value=assignment.story;persist();
  if(assignment.introSeen){enterHospital();return;}
  if(engine){engine.stop();engine.storyMusic=true;engine.audio.start();}overlay.value=null;screen.value='story';
}
function restartMission(){if(loading.value)return;mission.value?.finish(false,'Assignment restarted.');persist();enterHospital();}
function startupFailure(value){
  if(appDisposed)return;earlyStartupEngine=null;markPendingStartup(false);launchSerial++;loading.value=false;engine?.stop();mission.value=null;overlay.value=null;error.value=value?.message||'The hospital could not start. Please try again.';screen.value='startup-error';
}
async function retryPreparation(lighter=false){
  if(loading.value)return;
  return enterHospital(lighter);
}
async function enterHospital(lighter=false){
  if(loading.value||appDisposed)return;
  const serial=++launchSerial;
  let currentEngine=engine;
  markPendingStartup(true);
  loading.value=true;screen.value='loading';overlay.value=null;error.value=null;Object.assign(preparation,{label:'Preparing your assignment',progress:0,detail:'Your assignment will open automatically.'});
  feedbackTimers.clear();portraitSerial++;shotFlash.value=false;hit.value=false;soundCaption.value=null;
  try{
    // Paint the busy state before constructing anything expensive.
    await nextTick();await yieldToBrowser();
    if(lighter||!currentEngine)currentEngine=await recoverGraphicsEngine(serial);
    if(appDisposed||serial!==launchSerial)return;
    currentEngine.storyMusic=false;currentEngine.audio.start().catch(()=>{});
    if(currentEngine.startTask?.signal.aborted)await currentEngine.startPromise?.catch(()=>{});
    if(appDisposed||serial!==launchSerial)return;
    const assignment=prepareAssignment(save);persist();
    let next;
    const start=()=>{
      next=new Mission(save,assignment.seed,assignment.attempt);
      mission.value=next;result.value=null;toast.value=null;announcement.value=null;assignmentPortrait.value=portrait(next.target);
      return currentEngine.start(next,save.character);
    };
    let started;
    try{started=await start();}
    catch(value){
      if(appDisposed||serial!==launchSerial||currentEngine!==engine)return;
      if(currentEngine.compatibility||!(value instanceof GraphicsStartupError||currentEngine.contextLost))throw value;
      Object.assign(preparation,{label:'Reconnecting graphics',detail:'Retrying the same assignment with lighter graphics.'});
      await nextTick();await yieldToBrowser();
      if(appDisposed||serial!==launchSerial)return;
      currentEngine=await recoverGraphicsEngine(serial);
      if(appDisposed||serial!==launchSerial)return;
      started=await start();
    }
    if(appDisposed||serial!==launchSerial||currentEngine!==engine)return;
    if(!started)throw new Error('Preparation was interrupted. Please try again.');
    earlyStartupEngine=currentEngine;
    markIntroSeen(save);persist();ready.value=true;screen.value='game';loading.value=false;
    if(currentEngine.paused&&!overlay.value)openOverlay('pause');
    confirmGraphicsStartup(currentEngine);
    feedbackTimers.after('target-portrait',isTouch.value?4000:500,()=>{if(screen.value==='game'&&engine.mission===next){try{assignmentPortrait.value=engine.portrait(next.target,next.target.name.startsWith('Nurse')?'nurse':'doctor');}catch{}}});
    notification({text:next.china?'China infiltration · steal the third doctor’s identity, record the operation and escape':next.type==='evidence'?'Evidence only · find the keys, photograph three subjects, and leave without killing anyone':next.type==='rescue'?'Rescue operation · find both keys and reach the basement theatre':isTouch.value?'Find the current hospital information notice, then consult the doctor’s rota in the listed department. Tap USE to interact.':'Find the current hospital information notice, then consult the doctor’s rota in the listed department. Press E to interact.',kind:'info'});
  }catch(value){if(!appDisposed&&serial===launchSerial)startupFailure(value);}
  finally{if(!appDisposed&&serial===launchSerial)loading.value=false;}
}
function finishEnding(){const route=nextFlight(result.value,save);if(route){beginFlight(route);return;}showResults();}
function showResults(){engine.storyMusic=false;screen.value='results';if(result.value?.coins)engine.audio.start();else engine.audio.pause(true);}
function missionResult(value){automaticFlight.value=false;nativeFeedback(value.success?'success':'warning');result.value=value;overlay.value=null;persist();if(value.success&&['evidence','rescue'].includes(value.type)){const profile=engine.playerProfile||profileFor(save);engine.stop();activeStory.value=value.type==='rescue'?rescueEnding(profile,value.coins,{variant:mission.value.seed%3}):evidenceEnding(profile,value.coins,{infiltration:value.infiltration});screen.value='ending';engine.storyMusic=true;engine.audio.start();}else{screen.value='results';if(value.coins)engine.audio.start();}}
function toMenu() { earlyStartupEngine=null;markPendingStartup(false);cancelLiftSelection();launchSerial++;portraitSerial++;loading.value=false;error.value=null;mission.value=null;result.value=null;assignmentPortrait.value=null;automaticFlight.value=false;feedbackTimers.clear();shotFlash.value=false;hit.value=false;soundCaption.value=null;if(engine)engine.storyMusic=false;engine?.stop(); screen.value = 'menu'; overlay.value = null; announcement.value = null; toast.value = null;persist();syncCharacterPortraits(); }
function buy(id) { if (purchase(save, id)) { persist();engine?.refreshLoadout(); engine?.audio.purchaseCoin(); } }
function settingsChanged() { menuMusic.sync();persist(); engine?.applySettings(save.settings); }
function toggleSound() { save.settings.volume = save.settings.volume ? 0 : .5; settingsChanged(); }
function reloadGame(){markPendingStartup(true);persist();window.location.reload();}
function fullscreen() { if(native)return; if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(()=>{}); else document.exitFullscreen?.(); }
function globalKey(e) {
  if(loading.value&&e.code==='Escape'){e.preventDefault();toMenu();return;}
  if(screen.value==='travel'&&e.code==='Escape'){finishFlight();return;}
  if (overlay.value === 'map' && (e.code === 'KeyM' || e.code === 'Tab')) { e.preventDefault(); closeOverlay(); }
  else if (overlay.value === 'journal' && e.code === 'KeyJ') closeOverlay();
  else if (screen.value !== 'game' && e.code === 'Escape' && overlay.value) closeOverlay();
}
function confirmGraphicsStartup(current){
  feedbackTimers.after('startup-complete',8000,()=>{
    if(earlyStartupEngine!==current||current.contextLost||current.runtimeFailed)return;
    earlyStartupEngine=null;
    markPendingStartup(false);
  });
}
function updateGraphicsRecovery(interrupted){
  graphicsInterrupted.value=interrupted;
  feedbackTimers.cancel('startup-graphics-retry');
  if(screen.value!=='game'||earlyStartupEngine!==engine)return;
  const current=engine;
  if(!interrupted){confirmGraphicsStartup(current);return;}
  if(current.compatibility)return;
  feedbackTimers.after('startup-graphics-retry',4000,()=>{
    if(engine===current&&screen.value==='game'&&current.contextLost)enterHospital(true);
  });
}
async function recoverGraphicsEngine(serial){
  engine?.dispose();
  engine=null;
  // WebKit may briefly return an unusable context while the old GPU resources are released.
  for(const delay of [350,1000,2500]){
    await new Promise(resolve=>setTimeout(resolve,delay));
    if(appDisposed||serial!==launchSerial)return null;
    try{return replaceGameEngine(true);}
    catch(error){if(!(error instanceof GraphicsStartupError)||delay===2500)throw error;}
  }
}
function replaceGameEngine(compatibility){
    engine?.dispose();
    engine=null;
    ready.value=false;
    graphicsInterrupted.value=false;
    engine = new GameEngine(viewport.value, save.settings, {
      error:value=>{assetError.value=value.message;assetStatus.value='Character download interrupted · retry when entering';},
      assets:value=>{assetStatus.value=value.label;},
      loading:value=>{if(loading.value)Object.assign(preparation,{...value,progress:Math.max(preparation.progress,value.progress)});},
      fatal:startupFailure,
      graphics:updateGraphicsRecovery,
      ready:()=>{ready.value=true;assetError.value=null;syncCharacterPortraits();},
      contact:openContact,closePhone,instruments:value=>{instrumentOpen.value=value;},
      hud: state => Object.assign(hud, state),
      pause,persist,keyGuard:n=>{keyGuard.value=n;openOverlay('key-guard');}, lift:()=>openOverlay('lift'), map: () => openOverlay('map'), journal: () => openOverlay('journal'), lock: value => locked.value = value,
      notify: notification,
      announcement: value => { announcement.value = value; feedbackTimers.after('announcement',11000,()=>announcement.value=null); },
      soundCaption: text => { soundCaption.value=text; feedbackTimers.after('caption',6500,()=>soundCaption.value=null); },
      clue: value => { nativeFeedback(); clue.value = value; openOverlay('clue'); },
      badge: value => { badge.value = value; openOverlay('badge'); },
      shot: () => { nativeFeedback('shot');shotFlash.value = true; feedbackTimers.after('shot',95,()=>shotFlash.value=false); },
      hit: () => { hit.value = true; feedbackTimers.after('hit',260,()=>hit.value=false); },
      result:missionResult,
    },{compatibility,audioOutput});
    engine.presentationOnly=['travel','story','ending','loading','startup-error','results'].includes(screen.value);
    return engine;
}
onMounted(() => {
  try {
    replaceGameEngine(interruptedStartup());
  } catch (e) { error.value = `WebGL could not initialize. Try a browser with hardware acceleration enabled. ${e.message}`; }
  enableMenuSound();
  // Dev-only inspection enables browser acceptance tests without changing the shipped UI.
  if (import.meta.env.DEV || import.meta.env.MODE==='native-test') window.__ktd = debugBridge = { get engine() { return engine; }, get mission() { return mission.value; }, get save() { return save; }, get hud() { return hud; } };
  initializeNative({background:()=>{persist();engine?.resetTouch();if(screen.value==='game'&&!overlay.value)openOverlay('pause');else engine?.pause(true);},back:()=>{if(loading.value)toMenu();else if(overlay.value)closeOverlay();else if(screen.value==='game')pause();else if(screen.value==='travel')finishFlight();else if(screen.value==='results'||screen.value==='story'||screen.value==='ending')toMenu();else NativeApp.exitApp();}}).then(cleanup=>{if(appDisposed)cleanup();else nativeCleanup=cleanup;}).catch(()=>{});
  diagnosticGetter=()=>({platform,native,touch:isTouch.value,screen:screen.value,overlay:overlay.value,ready:ready.value,loading:loading.value,preparation:{...preparation},lastStart:engine?.lastStart,resources:engine?{...engine.renderer.info.memory}:null,error:error.value,position:engine?.playerPos?.toArray(),yaw:engine?.yaw,paused:engine?.paused,frame:engine?.renderer.info.render.frame,fps:engine?.performance.fps,state:engine?.mission?.state,ammo:engine?.ammo,flashlight:engine?.flashlight,clues:engine?.mission?.clues.length,controls:{...engine?.touchInput},inputEvents:{...engine?.inputEvents},coins:save.coins,upgrades:{...save.upgrades},settings:{...save.settings},audio:{state:engine?.audio.ctx?.state,samples:Object.keys(engine?.audio.samples||{}),voices:engine?.audio.dialogueBuffers.size},url:location.href});
  Object.defineProperty(window,'__northline',{configurable:true,get:diagnosticGetter});
  if(import.meta.env.DEV)stopCameraDiagnostics=startCameraDiagnostics(()=>engine);
  window.addEventListener('keydown',globalKey);window.addEventListener('pointerdown',menuGesture,{passive:true});window.addEventListener('touchend',menuGesture,{passive:true});window.addEventListener('click',menuGesture,{passive:true});window.addEventListener('keydown',menuGesture);document.addEventListener('visibilitychange',menuVisibility);
  removePageZoomRecovery=installPageZoomRecovery();removeGestureGuard=installGameGestureGuard(document,()=>screen.value==='game'&&!overlay.value&&(!phoneOpen.value||phoneCollapsed.value));
});
onBeforeUnmount(() => { cancelLiftSelection();appDisposed=true;launchSerial++;portraitSerial++;menuMusic.dispose();window.removeEventListener('pointerdown',menuGesture);window.removeEventListener('touchend',menuGesture);window.removeEventListener('click',menuGesture);window.removeEventListener('keydown',menuGesture);document.removeEventListener('visibilitychange',menuVisibility);removeGestureGuard();removePageZoomRecovery();stopCameraDiagnostics();nativeCleanup();feedbackTimers.dispose();engine?.dispose();audioOutput.dispose();engine=null;if(window.__ktd===debugBridge)delete window.__ktd;if(Object.getOwnPropertyDescriptor(window,'__northline')?.get===diagnosticGetter)delete window.__northline;window.removeEventListener('keydown',globalKey); });
</script>
<template>
  <main class="game-shell" :style="{ '--impairment-blur': `${(hud.impairmentStrength || 0)*3}px` }" :class="[{ 'mobile-mode':isTouch,'native-mode':native,'has-overlay':!!overlay, 'in-game': screen === 'game', 'disguise-hud':screen==='game' && !!hud.assignment?.infiltration, 'impaired': hud.impairment > 0 && screen === 'game', 'blackout': hud.blackout > 0 && screen === 'game', 'emergency': hud.state === 'escape' && screen === 'game' }, screen]">
    <div v-if="isTouch" class="rotate-phone"><Smartphone :size="44"/><h2>Turn your device.</h2><p>KTD plays in landscape. Rotate your device for the full game and touch controls.</p></div>
    <div ref="viewport" class="viewport" :class="{ 'shot': shotFlash, 'smoke-drift': hud.smoking && hud.outside }"></div>
    <div class="vignette" aria-hidden="true"></div><div class="grain" aria-hidden="true"></div>
    <template v-if="screen === 'menu'">
      <header class="menu-header"><a class="brand" href="#" @click.prevent="previewCountry=DEFAULT_HOSPITAL;toMenu()"><span class="brand-mark"><Plus :size="25" :stroke-width="1.3"/></span><span>{{previewCountry.hospital.toUpperCase()}}<small>MEDICAL CENTER</small></span></a><span class="menu-audio-button"><Headphones :size="14"/>{{menuSound?'MENU MUSIC ON':'MUSIC STARTS ON FIRST TAP'}}</span><div class="header-status"><span class="live-dot"></span> ALL SYSTEMS OPERATIONAL <span class="header-time">02:14 AM</span></div></header>
      <section class="menu-content">
        <div class="menu-intro">
        <div class="eyebrow"><span class="line"></span> A THIRD-PERSON STEALTH THRILLER</div>
        <h1 aria-label="KTD — Kill the Doctor"><span class="ktd-wordmark" aria-hidden="true">KTD</span><span class="title-full">KILL THE DOCTOR</span></h1>
        <p class="tagline">Everyone has a reason to be here.<br/>Yours is different.</p>
        <div class="mission-premise"><span class="section-number">01 /</span><p>Enter {{currentCountry.hospital}}. Follow the clues. Find your assigned target. Then get out before the hospital locks down.</p></div>
        </div>
        <div class="menu-launch">
        <div class="character-select"><div class="field-label">{{selectedProfile.name.toUpperCase()}} <span>SELECT YOUR PROTAGONIST</span></div>
          <div class="character-options"><button :class="{selected: save.character === 'male'}" @click="chooseCharacter('male')" :aria-pressed="save.character === 'male'"><img v-if="characterPortraits.male" :src="characterPortraits.male" alt="Adrian portrait"/><UserRound v-else :size="24"/><span>{{menuProfile('male').name.toUpperCase()}}<small>Male protagonist</small></span><Check v-if="save.character==='male'" :size="17"/></button><button :class="{selected: save.character === 'female'}" @click="chooseCharacter('female')" :aria-pressed="save.character === 'female'"><img v-if="characterPortraits.female" :src="characterPortraits.female" alt="Alex portrait"/><UserRound v-else :size="24"/><span>{{menuProfile('female').name.toUpperCase()}}<small>Female protagonist</small></span><Check v-if="save.character==='female'" :size="17"/></button><button :class="{selected:save.character==='custom'}" @click="chooseCharacter('custom')" :aria-pressed="save.character==='custom'"><img v-if="characterPortraits.custom" :src="characterPortraits.custom" alt="Custom character portrait"/><UserRound v-else :size="24"/><span>{{save.characterLooks?.custom?.name||menuProfile('custom').name}}<small>Your character</small></span><Check v-if="save.character==='custom'" :size="17"/></button></div>
        </div>
        <div class="studio-equipment-row"><button class="studio-launch" @click="openOverlay('characters')"><UserRound :size="16"/><span class="studio-action-label">Character studio</span></button><button class="studio-launch equipment-launch" @click="openOverlay('equipment')"><Crosshair :size="14"/><span class="studio-action-label">Equipment</span></button></div>
        <button class="campaign-selector" @click="openOverlay('campaign')"><span>{{save.playMode==='freestyle'?'FREEPLAY':'INTERNATIONAL STORY'}} · {{campaignProgress(save)}}/10</span><strong>{{currentCountry.name}} <small>{{currentCountry.hospital}}</small></strong><ChevronRight :size="16"/></button><button class="assignment-selector" :disabled="save.playMode!=='freestyle'" @click="save.playMode==='freestyle'&&openOverlay('assignment')"><span>{{save.playMode==='freestyle'?'ASSIGNMENT TYPE':'STORY ASSIGNMENT · AUTOMATIC'}}</span><strong>{{save.playMode!=='freestyle'&& currentCountry.id==='china'&&nextAssignment==='evidence'?'Disguise & evidence':TYPE_LABELS[nextAssignment]}}</strong><ChevronRight :size="16"/></button>
        <label v-if="save.playMode==='freestyle'" class="freeplay-difficulty">DIFFICULTY<select aria-label="Freeplay difficulty" v-model="save.settings.difficulty" @change="settingsChanged"><option v-for="d in freeplayDifficulties" :key="d.id" :value="d.id" :disabled="!d.available">{{d.label}}{{d.available?'':` · Story Level ${d.level}`}}</option></select></label><p class="mission-escalation">LEVEL {{campaignLevel(save)}} / 10 · {{save.completed?'INCREASING SURVEILLANCE':'FIRST ASSIGNMENT'}}</p><button class="primary start-button" @click="startMission" :disabled="loading"><span>{{ loading ? 'GAME LOADING' : 'ENTER THE HOSPITAL' }}<small>MISSION {{ String(campaignLevel(save)).padStart(2, '0') }} / {{ (save.playMode==='freestyle'?FREEPLAY_DIFFICULTIES.find(d=>d.id===effectiveDifficulty(save))?.label:save.settings.difficulty).toUpperCase() }}</small></span><ArrowRight :size="24"/></button>
        <div class="menu-links"><button @click="openOverlay('controls')"><CircleHelp :size="15"/> How to play</button><button @click="openOverlay('settings')"><Settings2 :size="15"/> Settings</button></div>
        <p v-if="error||assetError" class="error-message">{{error||'Character download paused. Enter the hospital to retry; your progress is safe.'}}</p>
        </div>
      </section>
      <aside class="scene-label"><span class="eyebrow">{{previewCountry.hospital.toUpperCase()}} / MAIN BUILDING</span><span class="scene-title">The night shift.</span><p>Three public floors. A locked basement.<br/>More than one kind of assignment.</p><div class="scene-meta"><span>THREE CONNECTED WINGS</span><span>G + 1 + 2 + B</span></div></aside>
      <footer class="menu-footer"><span><Headphones :size="13"/> HEADPHONES RECOMMENDED</span><span class="menu-version">{{ready?'READY TO ENTER':assetStatus.toUpperCase()}} <span class="live-dot" :class="{loading: !ready}"></span></span><button @click="openOverlay('credits')">BUILD 03.45.14 <ArrowUpRight :size="12"/></button></footer>
    </template>
    <TravelSequence v-if="screen==='travel' && flight" :from="flight.from" :to="flight.to" :audio="engine.audio" @finish="finishFlight"/>
    <StoryIntro v-if="screen==='story' && activeStory" :key="activeStory.id" :story="activeStory" :paused="!!overlay" @finish="enterHospital" @back="toMenu" @references="openOverlay('references')"/>
<aside v-if="save.guidanceNoticePending" class="guidance-milestone" role="status"><p>{{save.playMode==='story'?'You’ve experienced all three assignment types. From this country onwards, helpful guidance will be turned off.':'You’ve completed three Freeplay assignments. Helpful guidance is now off.'}} You can turn helpful guidance back on in Settings. Dialogue, warnings and sound cues stay on.</p><button @click="save.guidanceNoticePending=false;persist()">Got it</button><button @click="save.guidanceNoticePending=false;persist();openOverlay('settings')">Settings</button></aside>
    <StoryIntro v-if="screen==='ending' && activeStory" :key="activeStory.id" :story="activeStory" :paused="!!overlay" ending @finish="finishEnding" @back="finishEnding"/>
    <template v-if="screen === 'game'"><button v-if="hud.cover&&!isTouch&&!overlay" class="desktop-peek" aria-label="Peek from cover" @pointerdown.prevent="engine.setPeek(true);$event.currentTarget.setPointerCapture($event.pointerId)" @pointerup.prevent="engine.setPeek(false)" @pointercancel="engine.setPeek(false)" @lostpointercapture="engine.setPeek(false)">PEEK <kbd>P</kbd></button>
      <div v-if="!overlay && hud.itchSeconds>0" class="spit-immobilised" role="alert"><AlertTriangle :size="18"/><div><strong>SPIT HIT · MOVEMENT BLOCKED</strong><span>Recovering in {{hud.itchSeconds}}s · you can still look around</span></div><b>{{hud.itchSeconds}}</b></div><div v-else-if="!overlay && hud.spitWarning" class="spit-warning" role="alert"><AlertTriangle :size="18"/> Patient about to spit · move away or dodge sideways!</div>
      <HudNotices v-if="!overlay" :appointment="hud.appointment" :toast="toast" :phone-open="phoneOpen" :reports="!!hud.reports?.length"/>
      <div v-if="hud.assignment?.infiltration && !overlay && (!phoneOpen || phoneCollapsed)" :class="instrumentOpen ? 'equipment-overlay' : 'mission-status-stack'">
       <div v-if="hud.impairment>0 && !instrumentOpen" class="contamination-card" role="status"><Wind :size="15"/><strong>CONTAMINATION</strong><span>{{Math.ceil(hud.impairment)}}s recovery</span><small>Antidotes: ground and second floors (+ on your map).</small></div>
       <InfiltrationHUD v-model:expanded="checklistExpanded" :state="hud.assignment.infiltration" :engine="engine" :instruments="instrumentOpen"/>
      </div>
      <div v-if="hud.assignment?.infiltration?.poisoned&&!hud.assignment.infiltration.sealed&&!overlay" class="china-urgent" role="alert">QUICKLY! ENTER THE OFFICE AND LOCK THE DOOR BEFORE ANYONE SEES!</div>
      <PhoneMusic v-if="phoneOpen && !overlay" :collapsed="phoneCollapsed" @collapse="collapsePhone" :appointment="hud.appointment" :outside="hud.outside" :smoking="hud.smoking" :volume="save.settings.volume" @close="closePhone" @smoke="engine.toggleSmokeBreak()" @playing="phonePlaying"/>
      <button v-if="!phoneOpen && !overlay && hud.state!=='escape' && (hud.appointment || hud.outside) && !mission?.targetDown && !mission?.policeAlert" class="phone-launch" :class="{'with-prompt': hud.prompt}" @click="openPhone"><Smartphone :size="17"/> PHONE / MUSIC <small>{{hud.outside?'Outdoor break':'While you wait'}}</small></button>
      <header class="hud-top"><section class="mission-hud"><div class="eyebrow"><span class="live-dot" :class="{alert: hud.state==='escape'}"></span> {{ hud.state === 'escape' ? 'EMERGENCY / ESCAPE' : `${mission?.country?.name.toUpperCase() || 'KTD'} / INFILTRATION` }}</div><div class="objective-row"><span class="objective-number">{{ objectiveNumber }}</span><div><span class="objective">{{ hud.objective }}</span><small>{{ hud.location }} <span> / </span> {{ FLOORS[hud.floor].toUpperCase() }}</small></div></div><div v-if="mission?.type==='standard'" class="evidence-progress"><i v-for="n in 3" :key="n" :class="{active: n <= hud.clues}"></i><span>{{ hud.clues }}/3 CLUES FOUND</span></div></section>
        <section v-if="mission?.type==='standard'" class="target-hud"><div class="target-text"><span class="eyebrow">{{ hud.targetConfirmed ? 'IDENTITY CONFIRMED' : 'YOUR ASSIGNMENT' }}</span><strong>{{ mission?.target.name }}</strong><small>{{ (hud.clues && (!hud.covert?.documentRequired||hud.covert.documentTaken)) || hud.appointment ? `${mission?.target.room.name} · ${FLOORS[mission?.target.floor||0]}` : 'Department unknown' }}</small><small v-if="hud.appointment" class="appointment-detail">{{hud.appointment.complete?'Appointment complete':`Consultation · ${duration(hud.appointment.seconds)} left`}}<template v-if="hud.appointment.warningSeconds!==null"> · Leave warning in {{hud.appointment.warningSeconds}}s</template></small></div><div class="target-portrait" :class="{confirmed: hud.targetConfirmed}"><img :src="assignmentPortrait" alt="Assigned target portrait"/><span v-if="hud.state==='escape'"><Check :size="22"/></span><span v-else class="portrait-marker"><Target :size="14"/></span></div></section><section v-else class="special-assignment-hud"><span class="eyebrow">{{mission?.china?'Disguise & evidence':TYPE_LABELS[mission?.type]}}</span><strong>{{mission?.china?'Stolen identity / covert footage':mission?.photoOnly?'Collect proof. No casualties.':'Bring the patient out alive.'}}</strong><small v-if="mission?.china">VIDEO {{hud.assignment?.infiltration?.recordings.length||0}}/3 · {{hud.assignment?.infiltration?.mistakes||0}}/2 MISTAKES</small><small v-else>KEYS {{hud.assignment?.keys.length||0}}/2 <span v-if="mission?.photoOnly"> · PHOTOS {{hud.assignment?.photos.length||0}}/3</span><span v-else-if="hud.assignment?.patientReleased"> · PATIENT {{hud.assignment.patientFloor===hud.floor?`${hud.assignment.patientDistance}m away`:'on another floor'}}</span></small></section>
      </header>
      <div v-if="hud.state === 'escape'" class="countdown" :class="{urgent: hud.timer < 30}"><Radio :size="15"/><span>{{mission?.photoOnly?'SECURITY SWEEP':'POLICE RESPONSE'}}</span><strong>{{ countdown }}</strong><small>Reach an exit · ground floor</small></div>

      <div v-if="hud.covert && !overlay && hud.state!=='escape' && (hud.covert.documentRequired || hud.covert.coffee!=='optional'||hud.covert.targetTiming)" class="covert-stack">
       <div v-if="hud.impairment>0 && !instrumentOpen" class="contamination-card" role="status"><Wind :size="15"/><strong>CONTAMINATION</strong><span>{{Math.ceil(hud.impairment)}}s recovery</span><small>Antidotes: ground and second floors (+ on your map).</small></div>
       <div class="covert-status" role="status"><span v-if="hud.covert.documentRequired">ROTA: <b>{{hud.covert.documentTaken?'SECURED':!hud.covert.stealthRequired?'DIRECTORY IN RECORDS':`${hud.covert.breakState.toUpperCase()}${hud.covert.window?` · ${hud.covert.window}s`:''}`}}</b></span><span v-if="hud.covert.waitSeconds!==null&&hud.covert.waitSeconds!==undefined">Appointment ends in <b>{{duration(hud.covert.waitSeconds)}}</b> · wait outside</span><span v-if="hud.covert.visitorWarning">{{hud.covert.visitorWarning}}</span><span v-if="hud.covert.targetTiming">TARGET: <b>{{hud.covert.targetBreak}}</b></span><span v-if="hud.covert.storage">{{hud.covert.storage}}</span><span v-if="hud.covert.coffee!=='optional'" class="coffee-hint">COFFEE: {{hud.covert.coffee.toUpperCase()}}</span><span v-if="hud.covert.awaySeconds!==null">Doctor away <b>{{duration(hud.covert.awaySeconds)}}</b><template v-if="hud.covert.returnSeconds!==null"> · return ≈{{duration(hud.covert.returnSeconds)}}</template></span></div>
      </div>
      <div v-if="hud.scoped" class="scope-overlay" aria-label="Rifle scope"><span>SCOPED RIFLE / 80 M</span></div>
      <div class="reticle" :class="{aiming: hud.aiming, scoped:hud.scoped, hit}"><span></span><i></i><b></b></div>
      <button v-if="hud.prompt && !overlay" type="button" class="interaction-prompt" @pointerdown.stop @pointerup.stop.prevent="activatePrompt" @click.stop.prevent="activatePrompt"><kbd v-if="!isTouch">E</kbd><span>{{ hud.prompt.text }}</span></button>
      <div v-if="hud.reports?.length && !overlay && hud.state!=='escape'" class="witness-alert" role="status"><Eye :size="17"/><div><strong>{{hud.reports[0].reason==='privacy'?'SECURITY CALLED':hud.reports[0].reason==='camera'?'CAMERA SEEN':'WEAPON SEEN'}}</strong><span>{{hud.reports[0].name}} is reporting · {{hud.reports[0].seconds}}s</span><small>{{hud.reports[0].reason==='privacy'?'Staff are reporting the intrusion.':mission?.photoOnly?'Stay out of security’s view.':'Keep your weapon hidden until the objective.'}}</small></div></div>
      <div v-if="mission?.type==='standard' && hud.state==='escape' && !overlay" class="evacuation-reward"><Coins :size="15"/><span>STAFF BONUS <b>+{{hud.bonus||0}}</b></span><small>{{hud.evacuated||0}} evacuated · escape to bank coins</small></div>
      <button v-if="hud.extras?.sodas && hud.appointment && !hud.appointment.complete && !overlay" class="soda-action" @click="engine.extras.drink()">Drink Mystery Soda <b>×{{hud.extras.sodas}}</b><small>40% double wait / 60% half wait</small></button>
      <div v-if="hud.contact && !overlay" class="contact-status" :class="hud.contact.state"><UserRound :size="13"/><div><strong>{{hud.contact.name}}</strong><small>{{hud.contact.label}}</small></div></div>

      <div v-if="hud.impairment > 0 && !hud.assignment?.infiltration && (!hud.covert || hud.state==='escape')" class="status-effect"><Wind :size="15"/> CONTAMINATION <span>RECOVERY {{Math.ceil(hud.impairment)}}s</span></div>
      <div v-if="hud.blackout > 0" class="power-status"><Power :size="13"/> EMERGENCY POWER <small>{{ Math.ceil(hud.blackout) }}s</small></div>
      <div v-if="!overlay" class="npc-dialogues"><div v-for="(line,i) in hud.dialogues" :key="i" class="npc-dialogue" :style="{left: `${line.x}%`, top: `${line.y}%`}"><span>{{line.speaker}}</span><p>{{line.text}}</p></div></div>
      <div v-if="soundCaption && !overlay" class="ambient-caption">{{soundCaption}}</div>
      <div v-if="announcement && !overlay" class="announcement"><span><Radio :size="14"/> {{ announcement.label }}</span><p>“{{ announcement.text }}”</p></div>
      <footer class="hud-bottom"><section class="player-status"><div class="operative-name"><span class="status-bar"></span>{{ character.toUpperCase() }}<span class="eyebrow">{{ hud.hiding ? 'HIDING LOW' : hud.crouched ? 'DUCKING' : hud.suspicion > 70 ? 'EXPOSED' : hud.suspicion > 30 ? 'SUSPICIOUS' : 'UNNOTICED' }}</span></div><div class="stamina-track"><i :style="{width: `${hud.stamina}%`}"></i></div><p v-if="hud.injury" class="injury-status" role="status">{{hud.injury}}</p><div class="hud-tools"><button @click="engine.toggleDuck()" :class="{active:hud.crouched}" title="Duck (C)"><ArrowDown :size="16"/><span>DUCK</span></button><button @click="engine.toggleHide()" :class="{active:hud.hiding}" title="Take cover (H), tap P to peek"><Shield :size="16"/><span>HIDE</span></button><button @click="engine.toggleFlash()" :class="{active: hud.flashlight}" title="Toggle flashlight (F)"><Flashlight :size="16"/><kbd v-if="!isTouch">F</kbd></button><button @click="openOverlay('journal')" title="KTD Evidence Journal (J)"><BookOpen :size="16"/><kbd v-if="!isTouch">J</kbd></button><button @click="pause" title="Pause game (Space / Escape)"><Pause :size="15"/><kbd v-if="!isTouch">ESC</kbd></button><button @click="toggleSound" title="Toggle sound"><Volume2 v-if="save.settings.volume" :size="16"/><VolumeX v-else :size="16"/></button></div></section>
        <section class="weapon-status"><span class="weapon-label">{{ hud.reloading ? 'RELOADING' : (hud.weaponName||'SERVICE PISTOL') }}</span><div><strong>{{mission?.photoOnly?hud.assignment?.photos.length||0:String(hud.ammo).padStart(2,'0')}}</strong><span>/ {{mission?.photoOnly?'3 PHOTOS':String(hud.reserve).padStart(2,'0')}}</span><button v-if="!mission?.photoOnly" @click="engine.reload()" title="Reload (R)"><RotateCcw :size="14"/><kbd v-if="!isTouch">R</kbd></button></div><small>{{mission?.photoOnly?(isTouch?'Center the subject, then tap PHOTO':'Aim the camera · click to photograph · Space pauses'):isTouch?'Tap AIM, then FIRE':'Hold right mouse to aim · left mouse to fire'}}</small></section>
        <button class="minimap" :class="{'security-chase':hud.securityChase}" @click="openOverlay('map')" aria-label="Open hospital map"><MapView :floor="hud.floor" :hud="hud" :target="mission?.target" :clues="hud.clues" :assignment="hud.assignment" mini/><span><Map :size="13"/> {{FLOORS[hud.floor].toUpperCase()}} <kbd v-if="!isTouch">M</kbd></span><small v-if="hud.securityChase" class="guard-floors">SECURITY<span v-for="t in hud.threats.filter(t=>t.kind==='security'&&t.floor!==hud.floor)" :key="t.id"> · {{FLOOR_CODES[t.floor]}}</span></small></button>
      </footer>
      <div v-if="!isTouch && !locked && !overlay && (!phoneOpen || phoneCollapsed) && !instrumentOpen" class="mouse-hint">Click the scene for mouse look <span>·</span> arrow keys also turn</div>
      <div v-if="!isTouch && !overlay && (!phoneOpen || phoneCollapsed) && !instrumentOpen" class="desktop-gear"><button @click="engine.toggleWeapon()"><Crosshair :size="15"/> {{mission?.photoOnly?'CAMERA':hud.weaponDrawn?'HOLSTER':'DRAW'}} <kbd>G</kbd></button><button v-if="!mission?.photoOnly && save.upgrades.sniper" @click="engine.switchWeapon()">{{hud.weaponKind==='sniper'?'PISTOL':'RIFLE'}} <kbd>Q</kbd></button><button v-if="hasMask(save)" @click="engine.toggleMask()"><Shield :size="14"/> {{hud.masked?'REMOVE MASK':'MASK ON'}} <kbd>B</kbd></button></div>
      <TouchControls v-if="isTouch && !overlay && !loading && (!phoneOpen || phoneCollapsed) && !instrumentOpen" :engine="engine" :hud="hud" @map="openOverlay('map')" @journal="openOverlay('journal')" @pause="pause"/>
    </template>
    <section v-if="screen==='results' && result" class="results-screen"><div class="results-panel"><div class="eyebrow"><span class="line"></span> ASSIGNMENT {{ String(mission?.round).padStart(2,'0') }} / DEBRIEF</div><h2>{{ result.success ? 'OUT OF' : 'END OF' }}<br/><span>{{ result.success ? 'THE BUILDING.' : 'THE LINE.' }}</span></h2><p class="result-reason">{{ result.reason }}</p><div class="result-checks"><span :class="{yes: result.type==='standard'?result.targetDown:result.success}"><Check v-if="result.type==='standard'?result.targetDown:result.success" :size="15"/><X v-else :size="15"/> {{result.type==='evidence'?(result.infiltration?`${result.recordings}/3 VIDEO ANGLES`:`${result.photos}/3 PHOTOS`):result.type==='rescue'?(result.rescued?'PATIENT RESCUED':'RESCUE INCOMPLETE'):result.targetDown?'TARGET ELIMINATED':'TARGET ACTIVE'}}</span><span :class="{yes: result.escaped}"><DoorOpen :size="15"/> {{ result.escaped ? 'ESCAPED' : 'INTERCEPTED' }}</span><span><Clock :size="15"/> {{ duration(result.duration) }}</span></div><RewardCoins :key="`${result.countryId}-${save.attempts}`" :result="result" :balance="save.coins" @tick="engine?.audio.coinStack?.()" @complete="rewardComplete"/><p v-if="automaticFlight" class="auto-flight-note">Flight to {{nextFlight(result,save)?.to.name||currentCountry.name}} departing automatically…</p><div v-if="result.breakdown.length" class="reward-breakdown"><div v-for="row in result.breakdown" :key="row.label"><span>{{ row.label }}</span><b>+{{ row.coins }}</b></div></div><p v-else class="failure-reward">Rewards are earned only after a successful escape.</p><button class="primary" @click="nextMission"><span>{{ result.success ? campaignDone && save.playMode==='story'?'CAMPAIGN COMPLETE · PASSPORT':result.playMode==='freestyle'?'REPLAY FREEPLAY':'NEXT MISSION' : 'RETRY ASSIGNMENT' }}</span><ArrowRight :size="22"/></button><div class="result-actions"><button @click="openOverlay('equipment')"><Crosshair :size="16"/> Upgrade equipment</button><button @click="toMenu">Return to menu</button></div></div></section>
    <section v-if="screen==='game'&&graphicsInterrupted" class="graphics-recovery">
      <div><p role="status">Reconnecting graphics…</p><button class="secondary" @click="enterHospital(true)">Restart assignment with lighter graphics</button></div>
    </section>
    <MissionLoading v-if="loading||screen==='startup-error'" :key="launchSerial" :stage="preparation" :error="screen==='startup-error'?error:null" :country="currentCountry.name" @cancel="toMenu" @retry="retryPreparation()" @lighter="retryPreparation(true)" @reload="reloadGame"/>
    <div v-if="overlay" class="modal-backdrop" @click.self="closeOverlay">
      <section class="modal" :class="{wide: ['map','equipment','controls','characters','references'].includes(overlay),'map-modal':overlay==='map'}" role="dialog" aria-modal="true" :aria-label="overlay">
        <header class="modal-header"><span class="eyebrow">KTD / {{ overlay === 'clue' ? 'EVIDENCE' : overlay.toUpperCase() }}</span><button class="icon-button" @click="closeOverlay" aria-label="Close dialog"><X :size="20"/></button></header>
        <template v-if="overlay==='contact' && contactDialog"><div class="eyebrow">UNEXPECTED CONTACT / {{contactDialog.stage==='offer'?'IN PRIVATE':'GROUND FLOOR'}}</div><h2>{{contactDialog.name}}</h2><p class="modal-lead">{{contactDialog.stage==='refused'?'The visitor refused. They will leave the conversation and will not join you.':contactDialog.stage==='accepted'?'They agreed, but are still unarmed. Give them the spare pistol you brought for your contact.':contactDialog.stage==='armed'?'Spare pistol handed over. Your contact will act independently after the primary target is down.':contactDialog.stage==='offer'?'A risky offer. The primary target must still be eliminated first.':'A distressed visitor is pacing the atrium, trembling and asking for a quiet room.'}}</p><article v-if="contactDialog.stage!=='armed'" class="contact-conversation"><span>{{contactLines[contactDialog.index]?.speaker}}</span><p>“{{contactLines[contactDialog.index]?.text}}”</p></article><button v-if="contactDialog.index<contactLines.length-1" class="primary" @click="nextContactLine">CONTINUE <ArrowRight :size="18"/></button><div v-else-if="contactDialog.stage==='invite'" class="contact-choices"><button class="primary" @click="contactChoice('escort')">FIND A PRIVATE ROOM <ArrowRight :size="18"/></button><button class="secondary" @click="contactChoice('dismiss')">Leave them in peace</button></div><div v-else-if="contactDialog.stage==='offer'" class="contact-choices"><button class="primary" @click="contactChoice('recruit')">MAKE THE OFFER <ArrowRight :size="18"/></button><button class="secondary" @click="contactChoice('dismiss')">Go alone</button></div><div v-else-if="contactDialog.stage==='accepted'" class="contact-choices"><button class="primary" @click="contactChoice('handover')">HAND OVER SPARE PISTOL <ArrowRight :size="18"/></button><button class="secondary" @click="closeOverlay">Not yet</button></div><button v-else class="primary" @click="closeOverlay">RETURN TO THE ASSIGNMENT <ArrowRight :size="18"/></button></template>
        <template v-if="overlay==='campaign'"><div class="passport-heading"><span class="eyebrow">KTD / INTERNATIONAL ASSASSIN</span><h2>Your passport.</h2><p class="modal-lead">10 assignments. 10 countries. Complete each story destination to unlock it in Freeplay. All hospitals and characters are fictional.</p></div><div class="campaign-mode-tabs"><button :class="{selected:save.playMode==='story'}" @click="chooseMode('story')">{{campaignDone?'Story complete':'Continue story'}} · {{campaignProgress(save)}}/10</button><button :class="{selected:save.playMode==='freestyle'}" @click="chooseMode('freestyle','default')">Freeplay · {{availableCountries.length}} countries</button></div><div class="country-grid"><button v-if="save.playMode==='freestyle'" :class="{selected:currentCountry.default,unlocked:true}" @click="chooseMode('freestyle','default')"><small>FREEPLAY / ALWAYS AVAILABLE</small><strong>Nhalewick</strong><span>Default Hospital</span></button><button v-for="country in COUNTRIES" :key="country.id" :class="{selected:currentCountry.id===country.id,unlocked:selectableCountries.some(c=>c.id===country.id)}" :disabled="!selectableCountries.some(c=>c.id===country.id)" @click="chooseMode(save.playMode==='story'?'story':'freestyle',country.id)"><small>{{String(country.index+1).padStart(2,'0')}} / {{selectableCountries.some(c=>c.id===country.id)?(availableCountries.some(c=>c.id===country.id)?'COMPLETED':exploreStory?'EXPLORE':'AVAILABLE'):'LOCKED'}}</small><strong>{{selectableCountries.some(c=>c.id===country.id)?country.name:"🔒 ?"}}</strong><span v-if="selectableCountries.some(c=>c.id===country.id)">{{country.city}} · {{country.hospital}}</span></button></div><p class="modal-lead">{{save.playMode==='story'&&exploreStory?'All Story countries are unlocked for exploration. Choose any destination above.':campaignDone?'Campaign finished. Replay a completed Story, or switch to Freeplay.':'Complete the current Story assignment to unlock the next country.'}}</p></template>
        <template v-if="overlay==='assignment'"><h2>Choose the assignment.</h2><p class="modal-lead">{{screen==='game'?'Choosing a mission ends this attempt without a reward and starts the selected assignment. Your coins and upgrades stay saved.':'Special assignments also rotate into the campaign automatically. Choose one for your next round.'}}</p><div class="assignment-choices"><button v-for="type in ASSIGNMENT_TYPES" :key="type" @click="chooseAssignment(type)" :class="{selected:nextAssignment===type}"><strong>{{TYPE_LABELS[type]}}</strong><span>{{type==='standard'?'Investigate, confirm the assigned doctor, then escape.':type==='rescue'?'Detective · find keys, confront armed resistance, cuff any surrendered doctor and escort the patient out.':type==='infiltration'?'Steal a doctor’s identity, record the basement operation, then stop both doctors and escape.':'Find keys, take three evidence photographs, and escape without killing.'}}</span><Check v-if="nextAssignment===type" :size="17"/></button></div></template>
        <template v-if="overlay==='pause'"><h2>Take a breath.</h2><p class="modal-lead">The hospital can wait. Your mission is paused.</p><div class="pause-actions"><button class="primary" @click="closeOverlay"><span>RESUME MISSION</span><ArrowRight :size="20"/></button><button class="secondary" @click="restartMission">Restart mission</button><button v-if="save.playMode==='freestyle'" class="secondary" @click="overlay='assignment'">Choose a different mission</button><button class="secondary" @click="overlay='controls'">Controls & field guide</button><button class="secondary" @click="overlay='settings'">Settings</button><button class="text-button" @click="overlay='leave'">Abandon assignment</button></div></template>
        <template v-if="overlay==='leave'"><h2>Leave the assignment?</h2><p class="modal-lead">This mission will be recorded as unsuccessful. Your earned coins and upgrades stay saved.</p><button class="primary" @click="mission.finish(false, 'Assignment abandoned.');persist();toMenu();engine?.audio.failureCue()">ABANDON MISSION</button><button class="secondary" @click="closeOverlay">Keep playing</button></template>
        <template v-if="overlay==='characters'"><CharacterStudio :save="save" :engine="engine" @change="persist"/><button class="primary" @click="closeOverlay">SAVE LOOK <Check :size="18"/></button></template>
        <template v-if="overlay==='lift'"><h2>Choose your floor.</h2><p class="modal-lead">{{mission?.country?.hospital}} Medical Center / {{mission?.country?.name}}</p><div class="lift-floors"><button v-for="i in (hud.floorIds||[0,1,2,3])" :key="i" :class="{selected:selectedLiftFloor===i}" :disabled="selectedLiftFloor!==null || hud.floor===i || i===3 && !hud.basementReady" @pointerdown.prevent="useLift(i)" @click="$event.detail===0&&useLift(i)"><b>{{FLOOR_CODES[i]}}</b><span>{{FLOORS[i]}}<small>{{i===3&&!hud.basementReady?'LOCKED · access pass required':FLOOR_THEMES[i]}}</small></span><Check v-if="hud.floor===i" :size="18"/><ArrowRight v-else :size="18"/></button></div></template>
        <template v-if="overlay==='references'"><h2>Behind the case files.</h2><p class="modal-lead">{{STORY_NOTICE}}</p><div class="story-references"><article v-for="source in STORY_SOURCES" :key="source.id"><span class="eyebrow">{{source.publisher}}</span><a :href="source.url" target="_blank" rel="noopener noreferrer">{{source.title}} <ArrowUpRight :size="13"/></a><p>{{source.note}}</p></article></div></template>
        <template v-if="overlay==='map'"><div class="modal-title-row"><h2>Know your way out.</h2><div class="floor-tabs"><button v-for="i in (hud.floorIds||[0,1,2,3])" :key="i" :class="{selected:mapFloor===i}" @click="mapFloor=i">{{FLOOR_CODES[i]}}</button></div></div><div class="map-layout"><MapView :floor="mapFloor" :hud="hud" :target="mission?.target" :clues="hud.clues" :assignment="hud.assignment"/><aside class="map-notes"><span class="eyebrow">{{FLOORS[mapFloor].toUpperCase()}}</span><h3>{{FLOOR_THEMES[mapFloor]}}</h3><div class="map-legend"><span><i class="blue-dot"></i> Your position</span><span><i class="gold-dot"></i> Evidence terminals</span><span><i class="outline-dot"></i> Known departments</span><span>Green + · antidote on G and 2</span><span v-if="mission?.targetDown">Red dot · live security; accomplices after security is defeated. ? · search that room.</span><span v-if="mission?.type!=='standard'">K · keys / C · camera subjects</span></div><p>Doors connect the concourse and outer passages. Use either route to move between wings.</p><p>{{engine?.levels?.[hud.floor]?.hasLift===false?'The west stairwell connects the floors.':'Use the north lift to change floors.'}} The basement requires an access pass from Records during a special assignment. The main entrance is on the ground floor. From level six, use the west stairwell between floors 0–2 and the rear ground-floor exit.</p><p>Contaminated? Antidote cabinets are on the ground and second floors. Find the green + markers on this map. Each holds one free dose per assignment; its marker turns grey once used.</p><div v-if="hud.clues" class="known-location"><span class="eyebrow">CONFIRMED ASSIGNMENT</span><strong>{{ mission?.target.room.name }}</strong><small>{{ mission?.target.room.wing }} wing · {{FLOORS[mission?.target.floor||0]}}</small></div><button class="secondary" @click="closeOverlay">RETURN TO MISSION <kbd v-if="!isTouch">M</kbd></button></aside></div></template>
        <template v-if="overlay==='key-guard'"><h2>Basement-key security guard</h2><p class="modal-lead">Watch the patrol and nearby staff. Distract the guard, then crouch behind them to snatch the key unseen.</p><button class="secondary" @click="guardChoice('talk')">DISTRACT / TALK</button><button class="primary" @click="guardChoice('snatch')">SNATCH BASEMENT KEY</button><button class="secondary" @click="closeOverlay">LEAVE</button></template><template v-if="overlay==='journal'"><h2>KTD Evidence Journal</h2><section class="journal-assignment-type"><span class="eyebrow">ASSIGNMENT TYPE</span><h3>{{TYPE_LABELS[mission?.china?'infiltration':mission?.type]}}</h3></section><div v-if="mission?.type!=='standard'" class="special-journal"><h3>{{mission?.china?'Stolen identity':TYPE_LABELS[mission?.type]}}</h3><AssignmentBrief :mission="mission"/><div v-if="mission?.clues.length" class="journal"><article v-for="item in mission.clues" :key="item.type"><div><span class="eyebrow">{{item.source}}</span><h3>{{item.title}}</h3><p>{{item.text}}</p><small>RECORDED {{duration(item.time)}}</small></div></article></div><div v-if="mission?.china?.recordings.length" class="evidence-photos"><figure v-for="id in mission.china.recordings" :key="id"><video v-if="mission.videoClips?.[id]" :src="mission.videoClips[id]" controls playsinline preload="metadata" :aria-label="`Covert recording: ${id}`"/><img v-else-if="mission.photoImages?.[id]" :src="mission.photoImages[id]" :alt="`Recorded angle: ${id}`"/><figcaption>{{id}} · video secured</figcaption></figure></div><div v-if="mission?.photos.length" class="evidence-photos"><figure v-for="id in mission.photos" :key="id"><img v-if="mission.photoImages?.[id]" :src="mission.photoImages[id]" :alt="`Evidence photo: ${id}`"/><figcaption>{{id}}</figcaption></figure></div></div><template v-if="mission?.type==='standard'"><h2>Follow the clues.</h2><p v-if="hud.appointment" class="modal-lead">{{hud.appointment.complete?'The consultation has ended. The doctor is available.':`Consultation in ${hud.appointment.room}: ${duration(hud.appointment.seconds)} remaining. Leave when asked. Staff give a warning after five seconds, then call security if you remain for five more seconds. Wait outside for the patient to finish.`}}</p><p v-if="mission?.recordsLocation" class="modal-lead">The directory / rota is inside {{mission.recordsLocation.name}}, room {{mission.recordsLocation.number}}, {{FLOORS[mission.recordsLocation.floor]}}.</p><p class="modal-lead">{{ mission?.target.name }} / {{ hud.clues }} of 3 records found</p><div v-if="mission?.clues.length" class="journal"><article v-for="(item,i) in mission.clues" :key="item.type"><span class="section-number">0{{i+1}}</span><div><span class="eyebrow">{{item.source}}</span><h3>{{item.title}}</h3><p>{{item.text}}</p><small>RECORDED {{duration(item.time)}}</small></div></article></div><div v-else class="empty-journal"><BookOpen :size="32"/><p>Find the current notice on one of the hospital information boards to discover the document location. Collect the staff directory / rota from that department. Then cross-check the clinical handover logs.</p></div></template><button class="secondary" @click="closeOverlay">CONTINUE INVESTIGATION <kbd v-if="!isTouch">J</kbd></button></template>
        <template v-if="overlay==='clue' && clue"><div class="clue-icon"><BookOpen :size="27"/></div><h2>{{clue.title}}.</h2><span class="eyebrow">{{clue.source}}</span><p class="clue-text">{{clue.text}}</p><div class="record-state"><Check :size="15"/> ADDED TO EVIDENCE JOURNAL</div><button class="primary" @click="closeOverlay"><span>RECORD & CONTINUE</span><ArrowRight :size="20"/></button></template>
        <template v-if="overlay==='badge' && badge"><div class="clue-icon"><UserRound :size="27"/></div><span class="eyebrow">STAFF IDENTITY / VERIFIED</span><h2>{{badge.name}}</h2><p class="modal-lead">{{badge.role}}</p><div class="badge-match" :class="{matched: badge.target}"><Target :size="18"/> {{ badge.target ? 'MATCHES YOUR ASSIGNMENT' : 'DOES NOT MATCH YOUR ASSIGNMENT' }}</div><p>{{badge.target ? 'Identity confirmed. Complete the objective, then reach the main entrance before police respond.' : 'Continue your investigation. Verify the name on the badge before you act.'}}</p><button class="primary" @click="closeOverlay">CONTINUE <ArrowRight :size="20"/></button></template>
        <template v-if="overlay==='equipment'"><div class="modal-title-row"><div><h2>Travel light.</h2><p class="modal-lead">Equipment upgrades persist across assignments.</p></div><div class="equipment-balance"><Coins :size="18"/> {{save.coins}}</div></div><div class="expanded-loadout"><div><span class="eyebrow">EQUIPPED WEAPON</span><div class="loadout-choice"><button :class="{selected:save.loadout.weapon==='pistol'}" @click="save.loadout.weapon='pistol';loadoutChanged()">Pistol <small>{{weaponInfo(save,'pistol').capacity}} rounds / 28 m</small></button><button :disabled="!save.upgrades.sniper" :class="{selected:save.loadout.weapon==='sniper'}" @click="save.loadout.weapon='sniper';loadoutChanged()">Scoped rifle <small>{{save.upgrades.sniper?`${weaponInfo(save,'sniper').capacity} rounds / 80 m`:'Unlock below'}}</small></button></div></div><div class="loadout-accessories"><button :disabled="!hasMask(save)" :class="{selected:save.loadout.mask}" @click="save.loadout.mask=!save.loadout.mask;loadoutChanged()"><Shield :size="17"/> Mask {{save.loadout.mask?'ON':'OFF'}}<small>{{hasMask(save)?'Blocks new gas exposure':'Purchase below'}}</small></button><button :class="{selected:save.appearance.jewelry}" @click="save.appearance.jewelry=!save.appearance.jewelry;loadoutChanged()">Steel jewelry {{save.appearance.jewelry?'ON':'OFF'}}<small>Remove before MRI</small></button></div></div><div class="upgrade-grid"><article v-for="(u,i) in UPGRADE_INFO.filter(u=>u.id!=='mask')" :key="u.id"><img class="upgrade-equipment-image" :src="`./images/equipment/${u.id}.png`" :alt="u.name" width="72" height="54"/><span class="eyebrow">LEVEL {{upgradeLevel(save,u.id)}} / {{u.max}}</span><h3>{{u.name}}</h3><p>{{u.description}}</p><button @click="buy(u.id)" :disabled="upgradeLevel(save,u.id)>=u.max || save.coins<upgradePrice(save,u.id)"><template v-if="upgradeLevel(save,u.id)>=u.max"><Check :size="15"/> FULLY UPGRADED</template><template v-else>UPGRADE <span><Coins :size="14"/> {{upgradePrice(save,u.id)}}</span></template></button></article></div><p class="equipment-tip">Eliminate the primary target first. Marked accomplices earn 25 coins; discovered hiders earn 60. Patients remain protected. Escape to bank rewards; buy masks, weapons and training. Create your own look in the character studio.</p></template>
        <template v-if="overlay==='settings'"><h2>Make yourself comfortable.</h2><div class="settings-list"><label><span>Helpful gameplay guidance<small>Keep dialogue and essential mission feedback</small></span><input type="checkbox" v-model="save.settings.helpfulGuidance" @change="settingsChanged"/></label><label><span>Sound volume<small>Music, atmosphere & effects</small></span><input type="range" min="0" max="1" step=".05" v-model.number="save.settings.volume" @input="settingsChanged"/></label><label><span>Spoken dialogue & announcements<small>Captions are always shown</small></span><input type="checkbox" v-model="save.settings.speech" @change="settingsChanged"/></label><label><span>{{isTouch?'Camera sensitivity':'Mouse sensitivity'}}</span><input type="range" min=".3" max="2" step=".1" v-model.number="save.settings.sensitivity" @input="settingsChanged"/></label><label><span>Scene brightness<small>Brighten the hospital view</small></span><input aria-label="Scene brightness" type="range" min=".75" max="1.75" step=".05" v-model.number="save.settings.brightness" @input="settingsChanged"/></label><label><span>Torch brightness<small>Adjust the flashlight beam</small></span><input aria-label="Torch brightness" type="range" min=".5" max="2.5" step=".1" v-model.number="save.settings.flashlightBrightness" @input="settingsChanged"/></label><label><span>Visual quality<small>Balanced helps slower devices</small></span><select v-model="save.settings.quality" @change="settingsChanged"><option value="high">High</option><option value="balanced">Balanced</option><option value="low">Low</option></select></label><label><span>Mission difficulty<small>Applies to your next assignment</small></span><select v-if="save.playMode==='freestyle'" aria-label="Freeplay difficulty" v-model="save.settings.difficulty" @change="settingsChanged"><option v-for="d in freeplayDifficulties" :key="d.id" :value="d.id" :disabled="!d.available">{{d.label}}{{d.available?'':` · Reach Story Level ${d.level}`}}</option></select><select v-else v-model="save.settings.difficulty" @change="settingsChanged"><option value="relaxed">Relaxed · 150s escape</option><option value="standard">Standard · 110s escape</option><option value="hard">Hard · 75s escape</option></select></label></div><button v-if="!native" class="secondary" @click="fullscreen"><Maximize :size="16"/> Toggle fullscreen</button><p class="settings-note">Your settings, coins, and equipment save automatically in this browser.</p></template>
        <template v-if="overlay==='controls'"><h2>Your night-shift field guide.</h2><p class="modal-lead">Mystery Soda is sold in the atrium vending machine on every floor, including the basement for 5 coins. Drink while a consultation is underway: 40% doubles the remaining wait; 60% halves it. From level five, find the service key in Records, enter the closed Laboratory and take a fictional Dream Vial. Invite a contact to follow, lead them outside the confirmed target’s office, offer the vial, then call the doctor for help. The doctor comes out to assist the collapsed contact. Emergency admits visitors without a privacy warning.</p><p class="modal-lead">Later assignments restrict exact staff allocations. Watch the department’s custodian leave for a bathroom break, then collect the paper rota unseen. From round four, cross-check the wing handover log before confirming a badge.</p><p class="modal-lead">An alternative target route: collect the fictional KTD compound in Pharmacy, verify the target, and tamper with their personal coffee on the office desk in six designated levels while nobody is watching. After any consultation, the doctor leaves for the bathroom. Tamper unseen, then leave before the body is discovered. Being seen taking the rota or tampering with coffee ends the assignment.</p><div class="controls-layout"><section v-if="isTouch" class="controls-list"><div><span>Move / strafe</span><b>Left thumbstick</b></div><div><span>Look around</span><b>Drag right side</b></div><div><span>Zoom camera</span><b>Pinch the scene with two fingers</b></div><div><span>Run / duck / hide</span><b>RUN / DUCK / HIDE</b></div><div><span>Doors, badges, clues, lift</span><b>USE</b></div><div><span>Draw / holster</span><b>DRAW / HOLSTER</b></div><div><span>Switch weapon / mask</span><b>RIFLE / MASK</b></div><div><span>Flashlight</span><b>LIGHT</b></div><div><span>Aim / shoot</span><b>AIM / FIRE</b></div><div><span>Adjust aim while firing</span><b>Drag FIRE</b></div><div><span>Reload</span><b>RELOAD</b></div><div><span>Map / journal / pause</span><b>Top-right icons</b></div></section><section v-else class="controls-list"><div><span>Move / strafe</span><b><kbd v-if="!isTouch">W</kbd><kbd v-if="!isTouch">A</kbd><kbd v-if="!isTouch">S</kbd><kbd v-if="!isTouch">D</kbd></b></div><div><span>Look around</span><b>Mouse / <kbd v-if="!isTouch">←</kbd><kbd v-if="!isTouch">→</kbd></b></div><div><span>Run / duck</span><b><kbd v-if="!isTouch">SHIFT</kbd><kbd v-if="!isTouch">C · DUCK / H · HIDE</kbd></b></div><div><span>Read / inspect / use door</span><kbd v-if="!isTouch">E</kbd></div><div><span>Flashlight</span><kbd v-if="!isTouch">F</kbd></div><div><span>Aim / fire</span><b>Right / left mouse</b></div><div><span>Keyboard aim</span><kbd>V</kbd></div><div><span>Pause / resume</span><b><kbd>SPACE</kbd> / <kbd>ESC</kbd></b></div><div><span>Reload</span><kbd v-if="!isTouch">R</kbd></div><div><span>Draw / holster</span><kbd>G</kbd></div><div><span>Switch weapon / mask</span><b><kbd>Q</kbd><kbd>B</kbd></b></div><div><span>Map / clues / pause</span><b><kbd v-if="!isTouch">M</kbd><kbd v-if="!isTouch">J</kbd><kbd v-if="!isTouch">ESC</kbd></b></div></section><section class="field-guide"><article><span>01</span><div><h3>Investigate.</h3><p>Read the current hospital information notices to locate this country’s rota department, then collect its document unseen. Handover logs reveal further clues. Use the map to plan your route.</p></div></article><article><span>02</span><div><h3>Confirm the badge.</h3><p>Approach staff and {{ isTouch ? 'tap USE' : 'press E' }}. Target assignments and Disguise & Evidence use an assassin; Rescue uses an armed detective who conceals the sidearm upstairs; Evidence uses an unarmed detective. An unjustified draw fails only if someone witnesses it. Aim directly at the Target Doctor before drawing in public. Witnesses can warn the doctor, who may flee; crowd flight alone does not fail the mission. Follow the assignment’s rules for authorized targets. Patients are always protected.</p></div></article><article><span>03</span><div><h3>Find your exit.</h3><p>Shooting the primary target triggers an immediate alarm and evacuation. Office coffee remains covert until the body is discovered or a gun is fired. Only red-marked accomplices are bonus targets: runners earn 25 coins and hiders earn 60. Security guards retain their red map indicators. Search hidden accomplices after stopping all security; hidden accomplices have no map tracking. Three hidden accomplices in America and five in England must be stopped; other marked staff remain optional. In Freeplay, all accomplices are optional. In assignments with hidden accomplices, watch for telegraphed weapons and search hiding places. From level six, a rear exit and public stairs provide extra routes. Reach a ground-floor exit to bank rewards. Buy a mask to block gas, or find the hospital’s ground-floor or second-floor antidote cabinet marked + on the map to cure contamination. Keep guns and steel jewellery out of Radiology. Use HIDE beside a wall or inside an open uniform cupboard. PEEK (P on a keyboard) to look and shoot around a corner, then tap PEEK again to return to cover.</p></div></article><article><span>04</span><div><h3>An unexpected contact.</h3><p>In Story levels 2, 4, 7 and 10, a distressed visitor arrives after 30 seconds; in Freeplay, a distressed visitor may arrive during an assignment, alternating panicked runs with sudden quiet spells. Talk to them, lead them into an empty ground-floor bathroom, and talk again. After they accept, hand over your spare pistol in the bathroom. They keep it hidden until the primary target is down, then act independently.</p></div></article><article><span>05</span><div><h3>Story assignments and Freeplay.</h3><p>International Story assigns each country’s mission automatically. Choose mission types in the default Freeplay hospital or a completed country’s hospital. Read hospital notices and schedules to discover the department holding the basement pass and, on rescues, steal the theatre key from the roaming maintenance clinician while crouched behind them and out of witnesses’ sight. On a rescue, keep your firearm concealed upstairs, then confront the operating doctors in the basement. Stop those who resist, cuff anyone who surrenders, and escort the patient and detainee outside. Disguise & Evidence uses an assassin and requires a stolen identity, covert video and equipment handovers: follow its journal briefing. Other evidence assignments use CAMERA and PHOTO in place of weapon controls; collect all three images without killing anyone.</p></div></article></section></div><p class="controls-note">{{isTouch?'Use the movement stick and drag the right side to look. Pinch the scene to zoom. USE interacts, AIM steadies your weapon, and FIRE shoots. Maps and menus pause the mission. Your phone keeps the appointment running: listen to your playlist while waiting, or step outside for an optional smoke break.':'Click the scene to capture the mouse. Escape releases it. Maps and menus pause the mission. Your phone keeps the appointment running: listen to your playlist while waiting, or step outside for an optional smoke break.'}}</p><button class="primary" @click="closeOverlay">UNDERSTOOD <Check :size="18"/></button></template>
        <template v-if="overlay==='credits'"><h2>Nhalewick after hours.</h2><p class="modal-lead">KTD · Kill the Doctor · Playable browser edition</p><p>Built with Vue 3, Three.js, and Web Audio. Original modular hospital, procedural medical equipment, dynamic lighting, character rigs, and persistent mission progression.</p><p>Avatar assets from Ready Player Me / Wolf3D through the three.ws sample collection. Animation clips from Adobe Mixamo.</p><p>All people, events, and medical effects in this game are fictional.</p><p><a :href="assetUrl('credits.txt')" target="_blank" rel="noopener">Asset sources & license notices ↗</a></p><p>Human cough: OwlStorm / Owlish Media, CC0. Natural sneeze: markbryant / Freesound, CC0. Evacuation scream: Archeos / Freesound, CC0. Travel globe: Natural Earth, public domain. Recorded laughter: jodybruchon and Kalibrk / Freesound (CC0), with source records included in the audio assets. “gasp01.wav” by <a href="https://freesound.org/people/FreqMan/sounds/31356/" target="_blank" rel="noopener">FreqMan / Freesound</a>, licensed <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Sneaker footsteps by SpliceSound and weapon recordings by michorvath and moosegravy via Freesound (CC0); source records are included with the assets. Original story illustrations generated with ImageGen. NPC dialogue and announcements use ElevenLabs v3 through Replicate. Nigeria uses Nigerian Pidgin recordings with the built-in Rachel and Drew voices. Earlier Qwen3-TTS voices are bundled for fallback playback. Human sound effects are credited separately; source and license notices are included with the audio.</p><button class="secondary" @click="overlay='references'">Story references <BookOpen :size="15"/></button><span class="eyebrow">LOCAL SAVE / NO ACCOUNT REQUIRED</span></template>
      </section>
    </div>
  </main>
</template>

<style>
.china-urgent{position:absolute;z-index:35;top:17%;left:50%;transform:translateX(-50%);width:min(600px,65vw);padding:14px 20px;text-align:center;background:#591b22ee;border:2px solid #ff6565;color:#fff;font:700 13px/1.5 var(--mono);box-shadow:0 4px 20px #0006;pointer-events:none}@media(max-height:580px){.china-urgent{top:36%;width:48vw;font-size:10px;padding:8px 12px}}
</style>
