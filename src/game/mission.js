import {storyMission,STORY_MISSIONS} from './story-missions.js';
import {effectiveDifficulty,recordGuidanceProgress,applyStoryGuidance} from './progression.js';
import {normalizeColorPalettes,normalizeSavedColors} from './saved-colors.js';
import {securityCount} from './security-rules.js';
import {evidenceRoom,evidenceLabel} from './campaign-locations.js';
import {ChinaCase,chinaMission} from './china-rules.js';
import {countryPerson,coffeeLevel} from './population.js';
import {countryFor,campaignLevel,migrateInternational,recordInternationalResult,campaignProgress} from './international.js';
import {campaignChallenge} from './campaign.js';
import { rng, makeLayout, ALL_FLOORS as FLOORS, publicFloorIds } from './layout.js';
import {CHARACTERS,STAFF_BONUS,mayHitStaff,defaultAppearance,migrateCharacterSave,normalizeWardrobe,rememberCharacter} from './loadout.js';
import {assignmentType,ASSIGNMENT_TYPES} from './assignment-types.js';
export const SAVE_KEY = 'ktd-northline-v1';
export const UPGRADE_INFO = [
  { id: 'shoes', name: 'Lightweight footwear', description: 'Move 8% faster per level. Quieter steps reduce suspicion.', cost: 270, max: 3 },
  { id: 'light', name: 'High-output flashlight', description: 'A longer, brighter beam for the emergency corridors.', cost: 240, max: 3 },
  { id: 'filter', name: 'Recovery filter', description: 'Recover 25% faster from fictional patient status effects.', cost: 250, max: 3 },
  { id: 'suppressor', name: 'Sound suppressor', description: 'Reduce shot noise and delay the police response by 15 seconds.', cost: 330, max: 1 },
  {id:'mask',name:'N95 respirator (owned legacy upgrade)',description:'Complete protection against new gas exposure.',cost: 950,max:1},
  {id:'sniper',name:'Scoped rifle',description:'Unlock an 80 m rifle with a magnified scope. Switch weapons from the action bar.',cost: 500,max:1},
  {id:'magazine',name:'Extended magazines',description:'Adds two pistol rounds and one rifle round per level.',cost: 310,max:3},
  {id:'vitals',name:'Protective lining',description:'Makes incoming security fire less accurate. Three non-lethal wounds are still fatal.',cost: 280,max:3},
  {id:'reload',name:'Quick-change reload',description:'Reload 18% faster per level.',cost: 250,max:3},
  {id:'accuracy',name:'Precision sights',description:'Improve target acquisition by 3% per level.',cost: 280,max:3},
  {id:'power',name:'Weapon tuning',description:'Fire 12% faster per level with either weapon.',cost: 310,max:3},
  {id:'regularMask',name:'Regular face mask',description:'70% chance to block each new contamination exposure.',cost: 550,max:1},
  {id:'n95',name:'N95 respirator',description:'Complete protection from new gas exposure while equipped.',cost: 950,max:1},
];
export const STAFF = [
  { name: 'Dr. Elias Voss', role: 'Consultant', gender: 'male', hair: '#3a2921', skin: '#d4a078', accent: '#47758a', glasses: true },
  { name: 'Dr. Mara Chen', role: 'Specialist', gender: 'female', hair: '#171c26', skin: '#e3b298', accent: '#416f8d', glasses: false },
  { name: 'Nurse Amara Reed', role: 'Charge nurse', gender: 'female', hair: '#27211f', skin: '#8f5c42', accent: '#6e9cac', glasses: false },
  { name: 'Dr. Theo Hart', role: 'Registrar', gender: 'male', hair: '#6c5543', skin: '#e4b396', accent: '#657b92', glasses: false },
  { name: 'Dr. Sofia Vale', role: 'Attending', gender: 'female', hair: '#573a2d', skin: '#c58d6c', accent: '#426e79', glasses: true },
  { name: 'Nurse Jonas Beck', role: 'Senior nurse', gender: 'male', hair: '#8b7761', skin: '#dfbba0', accent: '#4a8193', glasses: false },
];
export function defaultSave(){return {coins:0,completed:0,attempts:0,character:'male',unlockedCharacters:CHARACTERS.filter(c=>!c.cost).map(c=>c.id),appearance:defaultAppearance(),customAppearance:defaultAppearance(CHARACTERS[2]),customSlots:[null,null,null],ownedOutfits:[],savedOutfitColors:[],colorPalettes:normalizeColorPalettes({}),colorDefaults:{},characterLooks:Object.fromEntries(CHARACTERS.filter(c=>c.id!=='custom').map(c=>[c.id,defaultAppearance(c)])),freeplayCompleted:0,guidancePolicy:2,guidanceMilestones:{story:false,freeplay:false},guidanceNoticePending:false,playMode:'story',storyReplayId:null,freeplayCountryId:null,internationalVersion:3,completedCountryIds:null,pendingTravel:null,campaignCompleted:null,countryId:'france',countryAttempts:Array(10).fill(0),loadout:{weapon:'pistol',mask:false,maskType:'n95'},storySeen:[],lastStory:'',upgrades:Object.fromEntries(UPGRADE_INFO.map(u=>[u.id,0])),settings:{helpfulGuidance:true,volume:.5,speech:true,sensitivity:1,brightness:1,flashlightBrightness:1,quality:'high',difficulty:'standard'}};}
export function readSave(storage, {exploreStory} = {}) {
  const blank = defaultSave();
  try {
    const data = JSON.parse(storage.getItem(SAVE_KEY));
    if (!data || typeof data !== 'object') return blank;
    for (const k of ['coins', 'completed', 'attempts']) blank[k] = Math.max(0, Math.floor(Number(data[k]) || 0));
    Object.assign(blank,migrateCharacterSave(data),migrateInternational(data,exploreStory));blank.ownedOutfits=normalizeWardrobe(data.ownedOutfits);blank.savedOutfitColors=normalizeSavedColors(data.savedOutfitColors);blank.colorPalettes=normalizeColorPalettes(data);
    for (const u of UPGRADE_INFO) blank.upgrades[u.id] = Math.min(u.max, Math.max(0, Math.floor(Number(data.upgrades?.[u.id]) || 0)));
    blank.loadout={weapon:data.loadout?.weapon==='sniper'&&blank.upgrades.sniper?'sniper':'pistol',mask:!!data.loadout?.mask&&!!(blank.upgrades.mask||blank.upgrades.n95||blank.upgrades.regularMask),maskType:data.loadout?.maskType==='regular'?'regular':'n95'};
    blank.storySeen=Array.isArray(data.storySeen)?data.storySeen.filter(id=>typeof id==='string').slice(-128):[];blank.lastStory=typeof data.lastStory==='string'?data.lastStory:'';
    const a=data.activeAssignment;
    // The case and target persist; watching its intro belongs to this page session.
    if(a&&a.round===blank.completed+1&&typeof a.storyId==='string'&&Number.isSafeInteger(a.seed)&&Number.isSafeInteger(a.attempt)&&a.attempt>=0)blank.activeAssignment={round:a.round,storyId:a.storyId,seed:a.seed,attempt:a.attempt,introSeen:false,type:ASSIGNMENT_TYPES.includes(a.type)?a.type:'standard'};
    blank.freeplayCompleted=Math.max(0,Math.floor(Number(data.freeplayCompleted)||0));blank.guidanceMilestones={story:data.guidanceMilestones?.story===true,freeplay:data.guidanceMilestones?.freeplay===true};blank.guidanceNoticePending=data.guidanceNoticePending===true;
    if (data.settings) {
      blank.settings.helpfulGuidance=data.settings.helpfulGuidance!==false;
      blank.settings.volume = Math.min(1, Math.max(0, Number(data.settings.volume) || 0));
      blank.settings.speech = data.settings.speech !== false;
      blank.settings.sensitivity = Math.min(2, Math.max(0.3, Number(data.settings.sensitivity) || 1));
      for(const [setting,min,max] of [['brightness',.75,1.75],['flashlightBrightness',.5,2.5]]){const value=Number(data.settings[setting]);if(Number.isFinite(value))blank.settings[setting]=Math.min(max,Math.max(min,value));}
      if (['high', 'balanced', 'low'].includes(data.settings.quality)) blank.settings.quality = data.settings.quality;
      if (['relaxed', 'standard', 'hard'].includes(data.settings.difficulty)) blank.settings.difficulty = data.settings.difficulty;
    }
    if((data.guidancePolicy||0)<2&&blank.guidanceMilestones.story&&campaignProgress(blank)<4){blank.guidanceMilestones.story=false;blank.settings.helpfulGuidance=true;blank.guidanceNoticePending=false;}
  } catch { /* A damaged or unavailable browser save starts a fresh profile. */ }
  recordGuidanceProgress(blank,{playMode:'story'},false);recordGuidanceProgress(blank,{playMode:'freestyle'},false);if(blank.playMode==='freestyle')blank.settings.difficulty=effectiveDifficulty(blank);
  return blank;
}
export function writeSave(storage, save) { try { rememberCharacter(save);storage.setItem(SAVE_KEY, JSON.stringify(save)); return true; } catch { return false; } }
export function upgradeLevel(save,id){const info=UPGRADE_INFO.find(u=>u.id===id);return info?Math.min(info.max,Math.max(0,Math.floor(Number(save.upgrades?.[id])||0),id==='n95'?Math.floor(Number(save.upgrades?.mask)||0):0)):0;}
export function upgradePrice(save,id){const info=UPGRADE_INFO.find(u=>u.id===id);return info?(info.cost-150)*(upgradeLevel(save,id)+1)+150:Infinity;}
export function purchase(save,id){
  const info=UPGRADE_INFO.find(u=>u.id===id);if(!info||!Number.isFinite(save.coins))return false;
  save.upgrades||={};const current=upgradeLevel(save,id);
  if(current>=info.max||(['mask','n95'].includes(id)&&(save.upgrades.n95||save.upgrades.mask)))return false;
  const cost=(info.cost-150)*(current+1)+150;if(save.coins<cost)return false;
  save.coins-=cost;save.upgrades[id]=current+1;save.loadout||={weapon:'pistol',mask:false,maskType:'n95'};
  if(['mask','n95','regularMask'].includes(id)){save.loadout.mask=true;save.loadout.maskType=id==='regularMask'?'regular':'n95';}if(id==='sniper')save.loadout.weapon='sniper';return true;
}

export class Mission {
  constructor(save, seed = Date.now(), attempt = save.attempts) {
    this.save=save;this.country=countryFor(save);applyStoryGuidance(save,this.country);this.playMode=save.playMode||'story';this.story=storyMission(this);seed=this.story?.seed??seed;attempt=this.story?0:attempt;this.random=rng(seed);this.seed=seed;
    this.round = campaignLevel(save);this.country=countryFor(save);applyStoryGuidance(save,this.country);this.playMode=save.playMode||'story';this.countryAttempt=save.countryAttempts?.[this.country.index]||0;this.selectionType=assignmentType(save);this.explicitInfiltration=this.selectionType==='infiltration';this.type=this.explicitInfiltration?'evidence':this.selectionType;this.keys=[];this.photos=[];this.photoImages={};this.videoClips={};this.operationDoctors=[];this.requiredHiddenIds=new Set();this.patientReleased=false;
    this.difficulty = effectiveDifficulty(save);this.challenge=campaignChallenge(this.round,this.difficulty);
    const doctors=STAFF.filter(s=>s.name.startsWith('Dr.'));const targetIndex=(attempt+Math.floor(this.random()*3))%doctors.length;
    const floors=publicFloorIds(this.round),floor = attempt === 0 ? 0 : floors[Math.floor(this.random()*floors.length)];
    const availableRooms = makeLayout(floor,this.country.index).rooms.filter(r => !((coffeeLevel(this.round)||this.playMode==='freestyle'&&this.difficulty==='hard')?!['clinic'].includes(r.kind):['cafe', 'office', 'utility', 'morgue', 'bathroom'].includes(r.kind)));
    this.target = { ...doctors[targetIndex],name:this.country.doctor,gender:this.country.gender, id: 'target', floor, room: availableRooms[Math.floor(this.random() * availableRooms.length)] };
    if(this.type!=='standard')this.target={...doctors[0],name:this.country.doctor,gender:this.country.gender,id:'operation-doctor-0',floor:3,room:makeLayout(3).rooms[0]};
    this.target=countryPerson(this.target,'doctor',this.country,this.seed,'target',0);
    this.state = 'investigate'; this.clues = []; this.elapsed = 0; this.timer = 0;
    this.eliminatedIds=new Set();this.hiddenAccompliceKills=0;this.accompliceKills=0;this.staffKills = 0; this.shots = 0; this.targetDown = false; this.identified = false; this.result = null;
    this.informationBoardFloor=this.story?0:this.round===1&&attempt===0?0:floors[(Math.abs(seed)+this.country.index)%floors.length];this.recordsNotice=false;this.locatedRecords=false;this.suspicion = 0; this.blackoutCount = 0;this.china=chinaMission(this)?new ChinaCase(this):null;
  }
  get weaponRequired(){return this.type==='standard'||this.type==='rescue'||!!this.china;}
  get operativeRole(){return this.type==='rescue'||this.photoOnly?'detective':'assassin';}
  get photoOnly(){return this.type==='evidence'&&!this.china;}
  clue(type) {
    if (this.clues.some(c => c.type === type) || this.result) return null;
    const target = this.china?{...this.target,name:this.china.doctorName,floor:this.country.id==='china'?2:0,room:this.country.id==='china'?makeLayout(2,this.country.index).rooms.find(r=>r.name==='Transplant Ward'):makeLayout(0,this.country.index).rooms.find(r=>r.kind==='office')}:this.target;
    const clues = {
      directory: { title: this.type==='standard'&&this.challenge.scheduleRequired?'Restricted staff allocation':'Department confirmed', text: this.type==='standard'&&this.challenge.scheduleRequired?`${target.name} works on the ${FLOORS[target.floor].toLowerCase()}, ${target.room.wing} wing. Exact allocations are restricted. Find the paper rota in ${evidenceLabel(this.country)} while its custodian is on a bathroom break.`:`${target.name} is assigned to ${target.room.name}, room ${target.room.number}, ${target.room.wing} wing, ${FLOORS[target.floor].toLowerCase()}.`, source: `${this.country.hospital} staff directory` },
      schedule: { title: 'Rounds schedule', text: `${target.name} is on consultation rounds in room ${target.room.number}. Look for ${target.glasses ? 'dark-rimmed glasses and ' : ''}${target.accent === '#47758a' ? 'slate-blue' : 'blue'} scrubs.`, source: 'Staff allocation terminal' },
      log: { title: 'Location verified', text: `The latest handover places ${target.name} inside ${target.room.name}, room ${target.room.number}. Their badge must match before you act.`, source: `${target.room.wing} wing handover log` },
    };
    if (!clues[type]) return null;
    const c = { ...clues[type], type, time: this.elapsed }; this.clues.push(c); return c;
  }
  identify() { if(this.challenge.verifyHandover&&!this.clues.some(c=>c.type==='log'))return false;if (!this.targetDown && !this.result) { this.identified = true; this.state = 'discovered'; } }
  canDamage(npc){
    if(this.result||npc.hiddenDormant||npc.dead||this.eliminatedIds.has(npc.id||npc))return false;
    if(this.weaponRequired&&['security','police'].includes(npc.role)&&mayHitStaff(this,npc))return true;
    if(this.china)return this.targetDown?mayHitStaff(this,npc):!!npc.operationDoctor&&this.china.recordings.length===3;
    if(this.type==='evidence')return false;
    if(this.type==='rescue')return !!npc.operationDoctor&&!!npc.rescueResisting&&!npc.rescueSurrendered;
    return mayHitStaff(this,npc);
  }
  eliminate(npc) {
    if (this.result || npc.dead||this.eliminatedIds.has(npc.id||npc)) return false;
    this.shots++;
    if (npc.role === 'patient') { return this.finish(false, 'A patient was harmed. The assignment is void.'); }
    if(this.weaponRequired&&['security','police'].includes(npc.role)&&mayHitStaff(this,npc)){this.eliminatedIds.add(npc.id||npc);return true;}
    if(this.targetDown&&(this.type!=='evidence'||this.china)&&mayHitStaff(this,npc)){if(!['security','police'].includes(npc.role))this.staffKills++;if(npc.complicity){this.accompliceKills++;if(npc.wasHidden)this.hiddenAccompliceKills++;}this.eliminatedIds.add(npc.id||npc);return true;}
    if(this.china){if(!npc.operationDoctor||this.china.recordings.length<3||this.operationDoctors.includes(npc.id))return false;this.eliminatedIds.add(npc.id||npc);this.operationDoctors.push(npc.id);this.staffKills++;this.targetDown=this.operationDoctors.length===2;if(this.targetDown)this.beginEscape(30);return true;}
    if(this.type==='evidence')return this.finish(false,'A person was harmed. This was an evidence-only assignment.');
    if(this.type==='rescue'){if(!npc.operationDoctor||!npc.rescueResisting||npc.rescueSurrendered)return this.finish(false,'A protected person or surrendered doctor was harmed during the rescue.');this.eliminatedIds.add(npc.id);this.operationDoctors.push(npc.id);return true;}
    if(!mayHitStaff(this,npc))return this.finish(false,'A person outside the authorized assignment was harmed.');
    if(npc.role==='police'){this.suspicion=100;this.eliminatedIds.add(npc.id||npc);return true;}
    this.eliminatedIds.add(npc.id||npc);this.staffKills++;if(npc.id!=='target'&&npc.complicity)this.accompliceKills++;
    if (npc.id === 'target') {
      this.targetDown = true; this.state = 'escape';
      this.beginEscape(65);
    } else { this.suspicion = Math.min(100, this.suspicion + 38); }
    return true;
  }
  beginEscape(suspicion=0){if(this.state!=='escape'||!this.timer){this.state='escape';this.timer=({relaxed:150,standard:110,hard:75})[this.difficulty]*this.challenge.escapeScale+(this.type==='rescue'?100:0)+(this.save.upgrades.suppressor?15:0)+(securityCount(this.round,this.playMode,this.difficulty)-1)*9;}this.suspicion=Math.max(this.suspicion,suspicion);}
  recordEvidence(type,title,text,source='Mission evidence'){if(this.result||this.clues.some(c=>c.type===type))return null;const c={type,title,text,source,time:this.elapsed};this.clues.push(c);return c;}
  collectKey(id){if(this.result||!['basement','theatre','laboratory'].includes(id)||this.keys.includes(id))return false;this.keys.push(id);if(this.type!=='standard')this.recordEvidence('key-'+id,id==='basement'?'Basement access secured':id==='theatre'?'Theatre key secured':'Laboratory key secured','Collected the '+id+' access key.');return true;}
  photograph(id){if(this.type!=='evidence'||this.result||!['ledger','consent','theatre'].includes(id)||this.photos.includes(id))return false;this.photos.push(id);this.recordEvidence('photo-'+id,'Evidence photograph: '+id,'Photograph secured and saved in the KTD Evidence Journal.');if(this.photos.length===3)this.beginEscape(0);return true;}
  releasePatient(){if(this.type!=='rescue'||!this.keys.includes('basement')||!this.keys.includes('theatre')||this.patientReleased||this.result)return false;if(!this.rescueEncounterReady)return false;this.patientReleased=true;this.state='rescue-escort';this.timer=0;return true;}
  tick(dt) {
    if (this.result) return;
    this.elapsed += dt;
    if (this.state === 'escape') { this.timer = Math.max(0, this.timer - dt); if (this.timer <= 0) return this.finish(false, 'Police sealed the exits before you escaped.'); }
    else this.suspicion = Math.max(0, this.suspicion - dt * 1.1);
  }
  escape(patientPresent=false) { if(this.playMode==='story'&&[...(this.requiredHiddenIds||[])].some(id=>!this.eliminatedIds.has(id)))return; if(this.china){if(!this.targetDown||this.china.recordings.length!==3||!this.china.poisoned||!this.china.badge)return;return this.finish(true,'Covert recordings secured. Both operating doctors stopped. You escaped with the evidence.');} if (this.type==='evidence'&&this.photos.length!==3||this.type==='rescue'&&(!this.patientReleased||!patientPresent)||this.type==='standard'&&!this.targetDown)return; if (!this.result) return this.finish(true,this.type==='rescue'?'Patient rescued. You escorted the patient and any surrendered doctor safely outside.':this.type==='evidence'?'Evidence secured. You escaped with all three photographs and no casualties.':'Assignment complete. You left the hospital before lockdown.'); }
  accompliceBonus(){return (this.accompliceKills-this.hiddenAccompliceKills)*STAFF_BONUS+this.hiddenAccompliceKills*60;}
  finish(success, reason) {
    if (this.result) return this.result;
    this.state = 'results';
    const breakdown = success ? this.china?[{label:'Three verified video angles',coins:300},{label:'Stolen identity infiltration',coins:100},{label:'Successful escape',coins:160},{label:'Marked accomplices',coins:this.accompliceBonus()}]:this.type==='evidence'?[{label:'Verified photographs',coins:this.photos.length*100},{label:'Nonviolent escape',coins:160}]:this.type==='rescue'?[{label:'Patient rescued',coins:300},{label:'Unauthorized procedure interrupted',coins:160},{label:'Successful escort',coins:100},{label:'Marked accomplices',coins:this.accompliceBonus()}]:[
      { label: 'Assigned target', coins: 140 }, { label: 'Successful escape', coins: 100 },
      { label: 'Evidence collected', coins: this.clues.length * 20 },
      { label: 'Marked accomplices', coins: this.accompliceBonus() },
      { label: 'Efficient escape', coins: Math.min(60, Math.floor(this.timer / 3)) },
    ] : [];
    const coins = breakdown.reduce((sum, row) => sum + row.coins, 0);
    const balanceBefore=this.save.coins;recordInternationalResult(this.save,this,success);recordGuidanceProgress(this.save,this,success);this.save.coins += coins; this.save.attempts++; if (success) this.save.completed++;
    this.result = { infiltration:!!this.china,recordings:this.china?.recordings.length||0, balanceBefore,balanceAfter:this.save.coins,countryId:this.country.id,playMode:this.playMode,campaignComplete:this.save.campaignCompleted===10,type:this.type,photos:this.photos.length,rescued:this.type==='rescue'&&success,success, reason, coins, breakdown, duration: this.elapsed, targetDown: this.targetDown, escaped: success, staffKills: this.staffKills, clues: this.clues.length };
    return this.result;
  }
}
