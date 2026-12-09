import {isCountryPage,recordedCountryAnnouncement} from './hospital-announcements.js';
const smoothRange=(value,min,max)=>{const t=Math.max(0,Math.min(1,(value-min)/(max-min)));return t*t*(3-2*t);};
import {weatherBuffer} from './weather-audio.js';
import {countryVoice} from './country-voices.js';
import {HospitalFoley,FOLEY_FILES} from './foley.js';
import { assetUrl } from './asset-url.js';
import { native,nativeAnnouncement,stopNativeSpeech } from '../mobile/platform.js';
import { dialogueKey,ANNOUNCEMENT_LINES } from './life-rules.js';
import {waitFor} from './startup.js';
const AUDIO_REVISION='3.0.0';
const DIALOGUE_MAX_BYTES=8*1024*1024,DIALOGUE_MAX_ENTRIES=32,DIALOGUE_MAX_PENDING=8;
export const HOSPITAL_SAMPLE_FILES=Object.freeze({'coffee-stir':'/audio/coffee-stir-v339.mp3','rain-field':'/audio/rain-field-v313.mp3','ambulance-field':'/audio/ambulance-field-v315.mp3','car-engine':'/audio/car-engine-v315.mp3','car-road':'/audio/car-road-v315.mp3','flight-airplane':'/audio/flight-airplane.mp3','laugh-male':'/audio/laugh-male.mp3','laugh-female':'/audio/laugh-female.mp3',newborn:'/audio/newborn-cry.mp3',labor:'/audio/labor-groan.mp3',breathing:'/audio/labor-breathing.mp3',sneeze:'/audio/sneeze-human-v29.mp3','evacuation-scream':'/audio/evacuation-scream-v29.mp3',hawk:'/audio/hawk-v319.mp3',cough:'/audio/cough-warning.mp3',gasp:'/audio/witness-gasp.mp3','pain-female':'/audio/pain-female.mp3','pain-male':'/audio/pain-male.mp3','distress-female':'/audio/distress-female.mp3','distress-male':'/audio/distress-male.mp3',...FOLEY_FILES});
export const MACHINE_DURATIONS=Object.freeze({'blood-pressure':4.8,monitor:.65,ventilator:3.4,zap:.19});
const disconnect=node=>{try{node?.disconnect();}catch{}};

// Accent is assigned once from identity, never from skin tone or the spoken line.
export function dialogueRegion(person={}){
  if(['standard','southern'].includes(person.voiceRegion))return person.voiceRegion;
  const identity=person.voiceId||person.name||'';let hash=2166136261;
  if(!identity)return 'standard';
  for(const char of identity)hash=Math.imul(hash^char.charCodeAt(0),16777619)>>>0;
  return hash%3===0?'southern':'standard';
}

export function announcementChimeBuffer(ctx){
  const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.88),ctx.sampleRate),data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++){
    const time=i/ctx.sampleRate;let sample=0;
    for(const [start,freq] of [[.015,392],[.355,329.63]]){const t=time-start;if(t>=0&&t<.5){const envelope=Math.min(1,t/.03)**2*Math.exp(-t*8);sample+=envelope*(Math.sin(2*Math.PI*freq*t)*.095+Math.sin(2*Math.PI*freq*2.001*t)*.004);}}
    data[i]=sample*Math.min(1,(data.length-i)/(ctx.sampleRate*.03));
  }
  return buffer;
}

// Finite, reusable machine cues: no permanent oscillator, timer or loop per bed.
export function hospitalMachineBuffer(ctx,kind){
  if(!Object.hasOwn(MACHINE_DURATIONS,kind))return null;const duration=MACHINE_DURATIONS[kind];
  const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate),data=buffer.getChannelData(0);let seed=81073,smooth=0;
  const pulse=(t,start,length)=>t<start||t>start+length?0:Math.sin(Math.PI*(t-start)/length)**2;
  for(let i=0;i<data.length;i++){
    const t=i/ctx.sampleRate;seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/4294967296*2-1;smooth+=.12*(noise-smooth);let value=0;
    if(kind==='blood-pressure'){
      const inflating=pulse(t,.08,3.12),release=pulse(t,3.28,1.38);
      const pump=.6+.4*Math.sin(t*2*Math.PI*5.3);
      value=inflating*pump*(.105*Math.sin(t*2*Math.PI*118)+.19*smooth)+release*.48*smooth;
    }else if(kind==='monitor'){
      const envelope=pulse(t,.025,.135);
      value=envelope*(.28*Math.sin(t*2*Math.PI*880)+.025*Math.sin(t*2*Math.PI*1760));
    }else if(kind==='ventilator'){
      const inhale=pulse(t,.06,1.55),exhale=pulse(t,1.86,1.42);
      value=(inhale*.42+exhale*.29)*smooth+.018*inhale*Math.sin(t*2*Math.PI*96);
    }else{
      const decay=Math.exp(-t*25),buzz=Math.sin(t*2*Math.PI*120);
      value=(noise*.25+buzz*.13)*Math.min(1,t/.008)*decay;
      // A second brief electrical spit keeps the cue distinct from a light switch.
      value+=pulse(t,.075,.035)*noise*.22;
    }
    const edge=Math.min(1,t/.006,(duration-t)/.015);data[i]=value*Math.max(0,edge);
  }
  return buffer;
}
export class HospitalAudio {
  constructor(settings,output) {
    this.output=output;this.settings=settings;this.ctx=null;this.nextNote=0;this.nextBeep=0;this.stepClock=0;this.enabled=true;this.noteIndex=0;this.samples={};
    this.ambientChannels=new Map();this.activeSamples=new Set();this.speechPriority=0;this.speechSerial=0;this.dialogueBuffers=new Map();this.dialogueTakes=new Map();
    this.dialogueSizes=new Map();this.dialogueBytes=0;this.dialogueRequests=new Map();this.voiceEpoch=0;this.listenerFloor=0;this.listenerPosition={x:0,y:1.7,z:0,floor:0};this.clinicalBuffers=new Map();
    this.disposed=false;this.controlEpoch=0;this.effectEpoch=0;this.timers=new Set();this.ownedNodes=new Set();this.backgroundSources=new Set();this.activeSynth=new Set();this.loadLifetime=new AbortController();
  }
  ownsContext(ctx){return !this.disposed&&!!ctx&&this.ctx===ctx&&ctx.state!=='closed';}
  own(node){this.ownedNodes.add(node);return node;}
  setOutputActive(ctx,active){return this.output?this.output.setActive(this,active):active?ctx.resume():ctx.suspend();}
  async start() {
    if(this.disposed)return;
    this.playRequested=true;
    if(!this.settings.volume){this.enabled=true;return;}
    if(this.startPromise){this.pause(false);return this.startPromise;}
    this.enabled=true;this.controlEpoch++;
    const pending=this.startAudio();this.startPromise=pending;
    try{await pending;}finally{if(this.startPromise===pending)this.startPromise=null;}
  }
  async startAudio(){
    try {
      if (!this.ctx) {
        this.ctx = this.output?.open()||new (window.AudioContext || window.webkitAudioContext)();
        this.master = this.own(this.ctx.createGain()); this.master.gain.value = this.settings.volume * 0.45; this.master.connect(this.ctx.destination);
        this.music = this.own(this.ctx.createGain()); this.music.gain.value = 0.07; this.music.connect(this.master);
        this.lowpass = this.own(this.ctx.createBiquadFilter()); this.lowpass.type = 'lowpass'; this.lowpass.frequency.value = 9500; this.lowpass.connect(this.master);this.foley=new HospitalFoley(this.ctx,this.lowpass,this.samples);
        this.droneGain = this.own(this.ctx.createGain()); this.droneGain.gain.value = 0.08; this.droneGain.connect(this.music);
        for (const freq of [55, 82.41, 110.3]) { const o = this.own(this.ctx.createOscillator()); o.type = 'sine'; o.frequency.value = freq; o.connect(this.droneGain); o.start();this.backgroundSources.add(o); }
        const noiseBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
        const d = noiseBuffer.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const noise = this.own(this.ctx.createBufferSource()); noise.buffer = noiseBuffer; noise.loop = true;
        const filter = this.own(this.ctx.createBiquadFilter()); filter.type = 'lowpass'; filter.frequency.value = 240;
        const g = this.own(this.ctx.createGain()); g.gain.value = 0.025; noise.connect(filter); filter.connect(g); g.connect(this.master); noise.start();this.backgroundSources.add(noise);
      }
      const ctx=this.ctx,resuming=this.setOutputActive(ctx,true);
      Promise.resolve(resuming).then(()=>{if(this.ownsContext(ctx)&&!this.enabled)this.setOutputActive(ctx,false).catch(()=>{});}).catch(()=>{});
      await waitFor(resuming,{signal:this.loadLifetime.signal,timeout:2000});
      if(!this.ownsContext(ctx)||!this.enabled){if(this.ownsContext(ctx)&&!this.enabled)await this.setOutputActive(ctx,false);return;}
      this.setSettings(this.settings);await this.loadSamples();
    } catch { /* Captions and gameplay remain available without an audio device. */ }
  }
  setSettings(settings) {this.settings=settings;if(this.disposed)return;if(!settings.volume||!settings.speech)this.cancelVoices();if(this.ctx&&this.master)this.master.gain.setTargetAtTime(this.enabled?settings.volume*.45:0,this.ctx.currentTime,.12);
    if(settings.volume&&this.playRequested&&this.enabled&&!this.ctx&&!this.startPromise)this.start().catch(()=>{});
  }
  pause(paused) {
    if(this.disposed)return;this.controlEpoch++;this.enabled=!paused;
    if(paused)this.stopAmbient();this.setSettings(this.settings);
    try{if(this.ctx)this.setOutputActive(this.ctx,!paused&&!!this.settings.volume).catch(()=>{});}catch{}
  }
  failureCue(){
    const ctx=this.ctx;if(!ctx||this.disposed||!this.settings?.volume)return;
    const epoch=this.controlEpoch;Promise.resolve(this.setOutputActive(ctx,true)).then(()=>{if(this.disposed||this.ctx!==ctx||epoch!==this.controlEpoch)return;const gain=ctx.createGain();gain.gain.value=this.settings.volume*.08;gain.connect(ctx.destination);const now=ctx.currentTime;for(const [offset,freq,duration]of [[0,196,.35],[.13,146.83,.45],[.28,98,.70]]){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=freq;g.gain.setValueAtTime(0,now+offset);g.gain.linearRampToValueAtTime(1,now+offset+.015);g.gain.exponentialRampToValueAtTime(.001,now+offset+duration);o.connect(g);g.connect(gain);o.onended=()=>{o.disconnect();g.disconnect();};o.start(now+offset);o.stop(now+offset+duration);}const id=setTimeout(()=>{this.timers.delete(id);gain.disconnect();if(!this.enabled&&this.ctx===ctx)this.setOutputActive(ctx,false).catch(()=>{});},1200);this.timers.add(id);}).catch(()=>{});
  }
  delay(callback,ms){
    const epoch=this.effectEpoch,ctx=this.ctx;
    const id=setTimeout(()=>{this.timers.delete(id);if(this.ownsContext(ctx)&&this.enabled&&epoch===this.effectEpoch)callback();},ms);
    this.timers.add(id);return id;
  }
  clearTimers(){this.effectEpoch++;for(const id of this.timers)clearTimeout(id);this.timers.clear();}
  releaseSynth(record,stop=false){
    if(record.released)return;record.released=true;this.activeSynth.delete(record);record.source.onended=null;
    if(stop)try{record.source.stop();}catch{}
    for(const node of record.nodes)disconnect(node);if('buffer'in record.source)try{record.source.buffer=null;}catch{}
    record.nodes.length=0;
  }
  trackSynth(source,nodes,music=false){
    const record={source,nodes,music};this.activeSynth.add(record);source.onended=()=>this.releaseSynth(record);
    if(this.activeSynth.size>32)this.releaseSynth([...this.activeSynth].find(item=>!item.music)||this.activeSynth.values().next().value,true);
    return record;
  }
  tone(freq, length = .2, gain = .1, type = 'sine', destination) {
    if (!this.ctx || !this.enabled || this.disposed) return;
    const now = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(gain, now + .008); g.gain.exponentialRampToValueAtTime(.0001, now + length);
    o.connect(g); g.connect(destination || this.lowpass);this.trackSynth(o,[o,g],destination===this.music);o.start(now);o.stop(now + length + .05);
  }
  noise(length, gain, filterFreq = 900) {
    if (!this.ctx || !this.enabled || this.disposed) return;
    const n = this.ctx.createBuffer(1, this.ctx.sampleRate * length, this.ctx.sampleRate), data = n.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    source.buffer = n; filter.frequency.value = filterFreq; g.gain.value = gain; source.connect(filter); filter.connect(g); g.connect(this.lowpass);this.trackSynth(source,[source,filter,g]);source.start();
  }
  sound(name,options={}) {
    if(this.disposed||!this.enabled||!this.ctx)return;
    if(name==='failure'){this.tone(196,.34,.11,'sine');this.delay(()=>this.tone(146.83,.45,.10,'sine'),130);this.delay(()=>this.tone(98,.7,.08,'sine'),280);return;}
    if(name==='stir'){this.playSample('coffee-stir',options.position||this.listenerPosition,.24);return;}
    if(name==='gas'){this.noise(1.2,.10,1600);return;}
    if(name==='glass-break'){this.noise(.16,.10,5200);this.tone(2600,.08,.035,'triangle');this.delay(()=>this.noise(.12,.04,3200),95);return;}
    if(name==='vending'){this.tone(820,.09,.07,'sine');this.delay(()=>this.noise(.4,.10,210),100);this.delay(()=>this.tone(110,.16,.10,'triangle'),260);return;}
    if(name==='bottle-drop'){this.noise(.065,.13,650);this.tone(180,.1,.10,'triangle');this.delay(()=>this.noise(.04,.06,1000),100);return;}
    if(name==='bottle-pickup'){this.noise(.045,.045,1700);return;}
    if(['step','shot','rifle'].includes(name)&&this.enabled&&this.foley?.play(name,{...options,suppressed:!!this.settings.suppressor,stepScale:1/(1+(this.footwearLevel||0)*.15)}))return;
    if (name === 'flicker') this.hospitalMachine('zap',options.position||this.listenerPosition,.55);
    if(name==='rifle'){this.noise(.32,.68,2200);this.tone(48,.32,.4,'triangle');}
    if(name==='gasp'){if(this.samples.gasp){this.sampleNodes('gasp',{x:0,y:1,z:0},.6);return;}this.noise(.35,.28,2300);this.tone(310,.17,.05,'sine');}
    if(name==='sneeze'&&this.samples.sneeze)this.playSample('sneeze',options.position||this.listenerPosition,.24);
    if(name==='magnet'){this.tone(90,1.1,.25,'sawtooth');this.noise(.8,.18,500);}
    if (name === 'shot') { this.noise(.22, this.settings.suppressor ? .25 : .6, 3400); this.tone(62, .2, .4, 'triangle'); }
    if (name === 'step') this.noise(.065,.048/(1+(this.footwearLevel||0)*.15),550);
    if (name === 'door') { this.noise(.25, .07, 300); this.tone(130, .12, .04, 'triangle'); }
    if (name === 'clue') { this.tone(523, .22, .12); this.delay(() => this.tone(784, .3, .1), 130); }
    if (name === 'blackout') { this.noise(.6, .25, 250); this.tone(38, 1.2, .28, 'triangle'); }
    if (name === 'cough') { this.noise(.25, .25, 1000); this.delay(() => this.noise(.2, .2, 600), 280); }
    if (name === 'empty') this.tone(240, .035, .08, 'square');
    if (name === 'reload') { this.noise(.08, .12, 2300); this.delay(() => this.noise(.12, .13, 1300), 480); }
    if(name==='alarm'&&options.targetShot){
      this.tone(510,.31,.105,'sine');
      this.delay(()=>this.tone(405,.35,.075,'triangle'),230);
      this.delay(()=>this.tone(510,.28,.055,'sine'),490);
      return;
    }
    if (name === 'alarm') { this.tone(660, .3, .2); this.delay(() => this.tone(440, .3, .2), 320); }
  }
  purchaseCoin(){
    if(this.disposed||!this.settings?.volume)return;
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!this.ctx&&!this.output&&!Audio)return;
    const temporary=!this.ctx,ctx=this.ctx||this.output?.open()||new Audio(),epoch=this.controlEpoch;
    const cueOwner={},resume=this.output?this.output.setActive(cueOwner,true):ctx.resume();
    const release=()=>{
      if(this.output)return this.output.setActive(cueOwner,false).catch(()=>{});
      if(temporary)return ctx.close().catch(()=>{});
      if(!this.enabled&&this.controlEpoch===epoch)return ctx.suspend().catch(()=>{});
    };
    Promise.resolve(resume).then(()=>{
      if(this.disposed){release();return;}
      const now=ctx.currentTime,mix=ctx.createGain();
      mix.gain.value=this.settings.volume*.095;
      mix.connect(ctx.destination);
      const cue=[
        [0,3050,.10,.23,.015,'sine'],
        [.07,245,.37,.58,.039,'triangle'],
        [.09,490,.25,.20,.023,'sine'],
        [.31,205,.35,.44,.051,'triangle'],
        [.34,410,.26,.13,.050,'sine'],
      ];
      for(const [offset,frequency,length,level,attack,type] of cue){
        const start=now+offset,oscillator=ctx.createOscillator(),envelope=ctx.createGain();
        oscillator.type=type;
        oscillator.frequency.setValueAtTime(frequency,start);
        oscillator.frequency.exponentialRampToValueAtTime(frequency*.94,start+length);
        envelope.gain.setValueAtTime(.001,start);
        envelope.gain.linearRampToValueAtTime(level,start+attack);
        envelope.gain.exponentialRampToValueAtTime(.001,start+length);
        oscillator.connect(envelope);
        envelope.connect(mix);
        oscillator.onended=()=>{oscillator.disconnect();envelope.disconnect();};
        oscillator.start(start);oscillator.stop(start+length);
      }
      setTimeout(()=>{
        mix.disconnect();
        release();
      },720);
    }).catch(release);
  }
  coinStack(){if(!this.enabled||!this.ctx)return;this.tone(2100,.055,.065,'triangle');this.delay(()=>this.tone(3250,.035,.035,'sine'),18);this.noise(.025,.025,4200);}
  targetScream(person,position){
    const female=person?.gender==='female',name=female?'evacuation-scream':'distress-male',gain=female?.52:.47;
    this.playSample(name,position,gain);
    this.sampleNodes(name,position,gain*.17,false,null,{startDelay:.13});
    this.sampleNodes(name,position,gain*.055,false,null,{startDelay:.27});
  }
  evacuationScream(person,position,offset=0){const cue=()=>{if(person?.gender==='female')this.playSample('evacuation-scream',position,.65);else this.playSample('distress-male',position,.48);};if(offset)this.delay(cue,offset*1000);else cue();}
  flight({elapsed=0}={}){
    if(!this.ownsContext(this.ctx)||!this.enabled||!this.samples['flight-airplane'])return null;
    const ctx=this.ctx,source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=this.samples['flight-airplane'];source.loop=true;
    gain.gain.setValueAtTime(0,ctx.currentTime);gain.gain.linearRampToValueAtTime(.7,ctx.currentTime+.18);source.connect(gain);gain.connect(this.lowpass);
    const record=this.trackSynth(source,[source,gain]);try{source.start(ctx.currentTime,Math.max(0,elapsed)%source.buffer.duration);}catch{this.releaseSynth(record,true);return null;}return record;
  }
  flightArrival(){
    // A brief cabin-style arrival cue, separate from the engine recording.
    if(!this.ownsContext(this.ctx)||!this.enabled)return;
    this.tone(659.25,.42,.14,'sine');this.tone(523.25,.48,.08,'sine');
  }
  patientWarning(name,position){
    if(['hawk','cough','sneeze'].includes(name)&&this.samples[name])this.playSample(name,position,name==='sneeze'?.24:.42);else if(name!=='sneeze')this.sound(name);
  }
  hospitalMachine(kind,position=this.listenerPosition,gain=.3){
    if(!this.ownsContext(this.ctx)||!this.enabled||gain<=0||!Object.hasOwn(MACHINE_DURATIONS,kind))return null;
    if(position.floor!==undefined&&position.floor!==this.listenerFloor)return null;
    let buffer=this.clinicalBuffers.get(kind);if(!buffer){buffer=hospitalMachineBuffer(this.ctx,kind);this.clinicalBuffers.set(kind,buffer);}
    return this.sampleNodes(`machine-${kind}`,position,Math.min(1,gain),false,buffer);
  }
  patientPain(person={},position=this.listenerPosition,gain=.45){
    if(!this.settings.speech||position.floor!==undefined&&position.floor!==this.listenerFloor)return null;
    return this.playSample(person.gender==='female'?'pain-female':'pain-male',position,Math.min(1,gain));
  }
  distress(person={},position=this.listenerPosition,gain=.8,speaker=null){
    if(!this.settings.speech||position.floor!==undefined&&position.floor!==this.listenerFloor)return null;
    if(speaker)for(const record of [...this.activeSamples])if(record.speakerId===speaker.id)this.releaseSample(record,true);return this.sampleNodes(person.gender==='female'?'distress-female':'distress-male',position,Math.min(1,gain),false,null,{speakerId:speaker?.id,follow:speaker?.pos});
  }
  laugh(person={},position=this.listenerPosition,gain=.45,speakerId){
    if(!this.settings.speech||position.floor!==undefined&&position.floor!==this.listenerFloor)return null;
    if(speakerId)for(const record of [...this.activeSamples])if(record.speakerId===speakerId)this.releaseSample(record,true);
    return this.sampleNodes(person.gender==='female'?'laugh-female':'laugh-male',position,Math.min(1,gain),false,null,{speakerId});
  }
  stopDistress(){for(const record of [...this.activeSamples])if(record.name.startsWith('distress-'))this.releaseSample(record,true);}
  gasp(position){if(this.samples.gasp)this.playSample('gasp',position,.85);else this.sound('gasp');}
  async loadSamples() {
    if(!this.ownsContext(this.ctx))return;
    if(this.samplePromise) return this.samplePromise;
    const ctx=this.ctx,controller=new AbortController();this.sampleController=controller;const deadline=setTimeout(()=>controller.abort(),15000);
    const pending=Promise.allSettled(Object.entries(HOSPITAL_SAMPLE_FILES).filter(([name])=>!this.samples[name]).map(async([name,url])=>{
      const buffer=await waitFor(this.fetchBuffer(assetUrl(url)+`?v=${AUDIO_REVISION}`,ctx,controller),{signal:controller.signal,timeout:0});
      if(this.ownsContext(ctx)&&!controller.signal.aborted)this.samples[name]=buffer;
    }));this.samplePromise=pending;
    try{return await pending;}finally{clearTimeout(deadline);if(this.samplePromise===pending)this.samplePromise=null;if(this.sampleController===controller)this.sampleController=null;}
  }
  async fetchBuffer(url,ctx,controller){
    const valid=()=>this.ownsContext(ctx)&&!controller.signal.aborted;
    const canceled=()=>{const error=Error('Audio load canceled');error.name='AbortError';return error;};
    const response=await fetch(url,{signal:controller.signal});
    if(!valid())throw canceled();
    if(!response.ok&&!(native&&response.status===0))throw Error('Audio sample unavailable');
    const bytes=await response.arrayBuffer();if(!valid())throw canceled();
    const buffer=await ctx.decodeAudioData(bytes);if(!valid())throw canceled();return buffer;
  }
  sampleNodes(name,position,gain,loop=false,buffer=null,options={}) {
    const sample=buffer||this.samples[name];if(!this.ownsContext(this.ctx)||!this.enabled||!sample)return null;
    const source=this.ctx.createBufferSource(),panner=options.publicAddress?null:this.ctx.createPanner(),volume=this.ctx.createGain(),filters=[];source.buffer=sample;source.loop=loop;
    if(options.publicAddress){
      const high=this.ctx.createBiquadFilter(),low=this.ctx.createBiquadFilter(),speaker=this.ctx.createBiquadFilter();high.type='highpass';high.frequency.value=430;low.type='lowpass';low.frequency.value=2200;speaker.type='lowpass';speaker.frequency.value=2600;
      source.connect(high);high.connect(low);low.connect(speaker);speaker.connect(volume);filters.push(high,low,speaker);
    }else{
      panner.panningModel='HRTF';panner.distanceModel='inverse';panner.refDistance=name.startsWith('distress-')?6:name==='sneeze'?1.8:3;panner.maxDistance=25;panner.rolloffFactor=name==='sneeze'?1.15:.9;
      panner.positionX.value=position.x;panner.positionY.value=position.y||1;panner.positionZ.value=position.z;
      if(['ambulance-field','car-engine','car-road'].includes(name)){const distanceFilter=this.ctx.createBiquadFilter();distanceFilter.type='lowpass';distanceFilter.frequency.value=6500;source.connect(distanceFilter);distanceFilter.connect(panner);filters.push(distanceFilter);}else source.connect(panner);panner.connect(volume);
    }
    const conversation=name.startsWith('voice-')&&!options.publicAddress;
    volume.gain.value=gain*(conversation&&this.paActive()?.28:1);volume.connect(this.lowpass);source.playbackRate.value=options.rate||1;
    const record={source,panner,volume,filters,name,startedAt:this.ctx.currentTime+(options.startDelay||0),follow:options.follow,speakerId:options.speakerId,publicAddress:!!options.publicAddress,conversation,baseGain:gain,floor:options.publicAddress?undefined:position.floor};this.activeSamples.add(record);if(record.publicAddress)this.duckConversations();
    source.onended=()=>this.releaseSample(record);
    if(this.activeSamples.size>24)this.releaseSample([...this.activeSamples].find(item=>!item.source.loop)||this.activeSamples.values().next().value,true);
    try{source.start(this.ctx.currentTime+(options.startDelay||0),options.offset||0);}catch{this.releaseSample(record,true);return null;}return record;
  }
  paActive(){return [...this.activeSamples].some(record=>record.publicAddress&&!record.released);}
  duckConversations(){if(!this.ctx)return;const factor=this.paActive()?.28:1;for(const record of this.activeSamples)if(record.conversation&&!record.released)record.volume.gain.setTargetAtTime(this.enabled&&(record.floor===undefined||record.floor===this.listenerFloor)?record.baseGain*factor:0,this.ctx.currentTime,factor<1?.12:.55);}
  releaseSample(record,stop=false){
    if(!record||record.released)return;record.released=true;this.activeSamples.delete(record);record.source.onended=null;if(record.publicAddress)this.duckConversations();
    if(stop)try{record.source.stop();}catch{}
    disconnect(record.source);disconnect(record.panner);disconnect(record.volume);for(const filter of record.filters||[])disconnect(filter);try{record.source.buffer=null;}catch{}
    for(const [key,channel]of this.ambientChannels)if(channel===record)this.ambientChannels.delete(key);
  }
  playSample(name,position,gain=.5) {if(!this.enabled||gain<=0)return;return this.sampleNodes(name,position,gain);}
  weather(kind,outside,stormPulse=false){
    if(!this.ctx||!this.enabled)return;
    this.outside=outside;if(!outside){this.ambientSample('weather','',this.listenerPosition,0);for(const record of [...this.activeSamples])if(record.name==='thunder')this.releaseSample(record,true);return;}
    const wet=kind==='rain'||kind==='storm',type=wet?'rain-field':kind==='snow'?'weather-snow':'weather-wind';
    if(!wet&&!this.samples[type])this.samples[type]=weatherBuffer(this.ctx,kind==='snow'?'snow':'wind');
    this.ambientSample('weather',type,this.listenerPosition,kind==='storm'?.30:kind==='snow'?.09:wet?.20:.09);
    if(stormPulse){if(!this.samples.thunder)this.samples.thunder=weatherBuffer(this.ctx,'thunder');this.playSample('thunder',this.listenerPosition,.65);}
  }
  movingAudio(key,name,position,velocity,gain,reference=8){
    this.ambientSample(key,name,{...position,floor:0},gain);const c=this.ambientChannels.get(key);if(!c)return;
    const dx=position.x-this.listenerPosition.x,dz=position.z-this.listenerPosition.z,d=Math.max(1,Math.hypot(dx,dz));const radial=(dx*(velocity?.x||0)+dz*(velocity?.z||0))/d;
    const cutoff=Math.max(1000,6500/(1+d*.045))*(this.outside===false?.55:1);c.filters?.[0]?.frequency.setTargetAtTime(cutoff,this.ctx.currentTime,.25);c.panner.refDistance=reference;c.panner.maxDistance=100;c.panner.rolloffFactor=1.3;c.source.playbackRate.setTargetAtTime(Math.max(.92,Math.min(1.08,343/(343+radial))),this.ctx.currentTime,.15);
  }
  traffic(cars,outside){if(!this.ctx||!this.enabled)return;for(const [i,car]of cars.entries()){const p=car.root.position,d=Math.hypot(p.x-this.listenerPosition.x,p.z-this.listenerPosition.z),gain=outside?.22*(1-smoothRange(d,28,70))*(1-smoothRange(Math.abs(p.x),34,46)):0,velocity={x:car.speed*car.direction,z:0};this.movingAudio(`car-engine-${i}`,'car-engine',p,velocity,gain*.48,6);this.movingAudio(`car-road-${i}`,'car-road',p,velocity,gain*.65,6);}}
  siren(active,position,velocity={x:0,z:0}){if(!this.ctx||!this.enabled)return;this.movingAudio('ambulance','ambulance-field',position,velocity,active?(this.listenerFloor===0?(this.outside===false?.20:.70):.025):0,11);}
  ambientSample(key,name,position,gain) {
    if(!this.ownsContext(this.ctx))return;
    let channel=this.ambientChannels.get(key);
    if(channel&&gain<=.003){this.releaseSample(channel,true);return;}
    if(!channel&&gain>.003&&this.enabled) {const hash=Array.from(key).reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0),offset=(hash%997)/997*(this.samples[name]?.duration||0);channel=this.sampleNodes(name,position,0,true,null,{offset});if(channel)this.ambientChannels.set(key,channel);}
    if(channel){channel.floor=position.floor;channel.panner.positionX.value=position.x;channel.panner.positionY.value=position.y||1;channel.panner.positionZ.value=position.z;channel.volume.gain.setTargetAtTime(this.enabled?gain:0,this.ctx.currentTime,.55);}
  }
  cancelVoices(){
    this.voiceEpoch++;this.announcementSerial=(this.announcementSerial||0)+1;this.speechSerial++;this.speechPriority=0;
    if(this.utterance){this.utterance.onend=null;this.utterance.onerror=null;this.utterance=null;}
    globalThis.window?.speechSynthesis?.cancel();stopNativeSpeech();
    for(const [key,controller]of this.dialogueRequests){controller.abort();this.dropDialogue(key);}this.dialogueRequests.clear();
    for(const record of [...this.activeSamples])if(record.name.startsWith('voice-')||record.name==='pa-chime')this.releaseSample(record,true);
  }
  stopAmbient() {
    this.clearTimers();this.cancelVoices();this.foley?.stop();this.stepClock=0;
    for(const record of [...this.activeSamples])this.releaseSample(record,true);this.ambientChannels.clear();
    for(const record of [...this.activeSynth])if(!record.music)this.releaseSynth(record,true);
  }
  setListener(position,direction,floor=0) {if(this.ctx&&floor!==this.listenerFloor)for(const record of this.activeSamples)if(record.floor!==undefined&&record.floor!==floor)record.volume.gain.setTargetAtTime(0,this.ctx.currentTime,.15);this.listenerFloor=floor;
    this.listenerPosition.x=position.x;this.listenerPosition.y=position.y;this.listenerPosition.z=position.z;this.listenerPosition.floor=floor;
    if(!this.ctx)return;for(const record of this.activeSamples)if(record.follow&&record.panner){record.panner.positionX.value=record.follow.x;record.panner.positionY.value=record.follow.y+1.5;record.panner.positionZ.value=record.follow.z;}const listener=this.ctx.listener;
    if(listener.positionX){listener.positionX.value=position.x;listener.positionY.value=position.y;listener.positionZ.value=position.z;listener.forwardX.value=direction.x;listener.forwardY.value=direction.y;listener.forwardZ.value=direction.z;listener.upX.value=0;listener.upY.value=1;listener.upZ.value=0;}
  }
  speak(text,person={},gain=1,priority=1) {
    const synth=globalThis.window?.speechSynthesis;
    if(this.disposed||!this.enabled||!this.settings.speech||this.settings.volume===0||!synth)return;
    if(synth.speaking&&this.speechPriority>priority)return;
    if(this.utterance){this.utterance.onend=null;this.utterance.onerror=null;}
    synth.cancel();this.speechPriority=priority;const serial=++this.speechSerial;
    const utterance=new SpeechSynthesisUtterance(text);utterance.lang=person.voiceLanguage||'en-US';utterance.rate=1;utterance.pitch=1;utterance.volume=this.settings.volume*Math.min(1,gain)*(priority>1?.7:.85);
    const language=(person.voiceLanguage||'en-US').toLowerCase(),english=synth.getVoices().filter(v=>v.lang.toLowerCase().startsWith(language.slice(0,2)));
    const local=english.filter(v=>v.lang.toLowerCase().replace('_','-')===language),voices=local.length?local:english;
    const match=person.gender==='female'?/Samantha|Zira|Victoria|Susan|Allison|Joanna|Female/i:/David|Alex|Fred|Aaron|Tom|Male/i;
    const voice=voices.find(v=>match.test(v.name))||voices[person.gender==='female'?0:Math.min(1,voices.length-1)];if(voice)utterance.voice=voice;
    const finish=()=>{if(!this.disposed&&serial===this.speechSerial){this.speechPriority=0;this.utterance=null;}};utterance.onend=finish;utterance.onerror=finish;this.utterance=utterance;synth.speak(utterance);
  }
  dropDialogue(key){this.dialogueBuffers.delete(key);this.dialogueBytes-=this.dialogueSizes.get(key)||0;this.dialogueSizes.delete(key);}
  pruneDialogue(){
    while(this.dialogueBuffers.size>DIALOGUE_MAX_ENTRIES||this.dialogueBytes>DIALOGUE_MAX_BYTES){
      const key=[...this.dialogueBuffers.keys()].find(candidate=>this.dialogueSizes.has(candidate));if(key===undefined)break;this.dropDialogue(key);
    }
  }
  voiceIsCurrent(epoch,ctx,position){return this.ownsContext(ctx)&&this.enabled&&epoch===this.voiceEpoch&&this.settings.speech&&!!this.settings.volume&&!(position?.floor!==undefined&&position.floor!==this.listenerFloor);}
  dialogueBuffer(key,ctx){
    let pending=this.dialogueBuffers.get(key);
    if(pending){this.dialogueBuffers.delete(key);this.dialogueBuffers.set(key,pending);return pending;}
    if(this.dialogueRequests.size>=DIALOGUE_MAX_PENDING)return null;
    const controller=new AbortController();this.dialogueRequests.set(key,controller);
    const deadline=setTimeout(()=>controller.abort(),12000);
    pending=waitFor(this.fetchBuffer(assetUrl(`audio/${key.startsWith('countries/')?'':'dialogue/'}${key}.mp3`)+`?v=${AUDIO_REVISION}`,ctx,controller),{signal:controller.signal,timeout:0}).then(buffer=>{
      if(this.dialogueBuffers.get(key)===pending){
        const size=Math.max(0,(buffer.length||0)*(buffer.numberOfChannels||1)*4);this.dialogueSizes.set(key,size);this.dialogueBytes+=size;this.pruneDialogue();
      }return buffer;
    }).catch(error=>{if(this.dialogueBuffers.get(key)===pending)this.dropDialogue(key);throw error;}).finally(()=>{clearTimeout(deadline);if(this.dialogueRequests.get(key)===controller)this.dialogueRequests.delete(key);});
    this.dialogueBuffers.set(key,pending);this.pruneDialogue();return pending;
  }
  async dialogue(text,person,gain,urgent=false,position=null,options={}) {
    if(this.disposed||!this.enabled||!this.settings.speech||!this.settings.volume)return;
    if(options.isCurrent&&!options.isCurrent())return;
    if(options.speakerId)for(const record of [...this.activeSamples])if(record.speakerId===options.speakerId)this.releaseSample(record,true);
    const take=options.countryTake||countryVoice(text,person);
    if(take?.pending)return;
    if(take?.fallbackLanguage){
      person={...person,voiceLanguage:take.fallbackLanguage};
      if(!take.key){
        const speak=()=>native?nativeAnnouncement(take.spokenText,this.settings.volume*gain,take.fallbackLanguage):this.speak(take.spokenText,person,gain,urgent?4:1);
        if(options.publicAddress&&this.ctx){
          this.paChimeBuffer||=announcementChimeBuffer(this.ctx);
          this.sampleNodes('pa-chime',position||this.listenerPosition,.65,false,this.paChimeBuffer,{publicAddress:true});
          this.delay(()=>{if(options.announcementSerial===this.announcementSerial)speak();},780);
        }else speak();
        return;
      }
    }else if(take)person={...person,voiceLanguage:take.language};
    const ctx=this.ctx,baseKey=dialogueKey(text,person.gender),epoch=this.voiceEpoch;
    if(!this.ownsContext(ctx)){if(!options.publicAddress&&!take?.strict)this.speak(take?.spokenText||text,person,gain,urgent?4:1);return;}
    const key=take?.key||baseKey+(dialogueRegion(person)==='southern'?'-alt':'');
    try {
      const pending=this.dialogueBuffer(key,ctx);if(!pending)return;const buffer=await pending;
      if(!this.voiceIsCurrent(epoch,ctx,position)||options.isCurrent&&!options.isCurrent())return;
      if(options.publicAddress&&options.announcementSerial!==this.announcementSerial)return;
      if(options.publicAddress){this.paChimeBuffer||=announcementChimeBuffer(ctx);this.sampleNodes('pa-chime',position||this.listenerPosition,.65,false,this.paChimeBuffer,{publicAddress:true});}
      return this.sampleNodes(`voice-${key}`,position||{x:0,y:1,z:0},gain*.9,false,buffer,{...options,startDelay:options.publicAddress?.78:0});
    }catch(error){if(!options.publicAddress&&!take?.strict&&(!options.isCurrent||options.isCurrent())&&error?.name!=='AbortError'&&this.voiceIsCurrent(epoch,ctx,position))this.speak(take?.spokenText||text,person,gain,urgent?4:1);}
  }
  announce(text) {
    if(this.disposed||!this.enabled||!this.settings.speech||!this.settings.volume||!ANNOUNCEMENT_LINES.includes(text)&&!isCountryPage(text))return;
    const announcementSerial=this.announcementSerial=(this.announcementSerial||0)+1;
    for(const record of [...this.activeSamples])if(record.publicAddress)this.releaseSample(record,true);
    const countryTake=recordedCountryAnnouncement(this.countryId,text);
    if(!countryTake&&this.countryId!=='nigeria'&&isCountryPage(text)&&!ANNOUNCEMENT_LINES.includes(text)){
      if(this.ctx){
        this.paChimeBuffer||=announcementChimeBuffer(this.ctx);
        this.sampleNodes('pa-chime',this.listenerPosition,.65,false,this.paChimeBuffer,{publicAddress:true});
        this.delay(()=>{
          if(announcementSerial!==this.announcementSerial)return;
          if(native)nativeAnnouncement(text,this.settings.volume*.56);
          else this.speak(text,{gender:'female'},.8,4);
        },780);
      }
      return;
    }
    const voicePlayMode=this.countryId==='nigeria'?'story':this.voicePlayMode;
    const person={gender:'female',voiceRegion:'standard',voiceCountry:this.countryId,voiceRole:'staff',voicePlayMode,voiceOrdinal:0};
    const directoryNotice=text.includes('staff directory');
    return this.dialogue(text,person,directoryNotice?.46:.8,true,this.listenerPosition,{publicAddress:true,announcementSerial,countryTake,rate:directoryNotice?.95:1});
  }
  update(dt, proximity, emergency, impairment, moving, running,footfalls=null) {
    if (!this.ctx || !this.enabled || this.disposed) return;
    const now = this.ctx.currentTime;
    this.music.gain.setTargetAtTime((.16 + proximity * .55 + (emergency ? .28 : 0))*1.2*(this.phoneMusic?.025:1), now, 1.4);
    this.lowpass.frequency.setTargetAtTime(impairment ? 500 : 9500, now, .4);
    if (now > this.nextNote) {
      const notes = [220, 261.63, 329.63, 246.94, 164.81, 293.66, 207.65, 220];
      this.tone(notes[this.noteIndex++ % notes.length], 2.5, .09, 'triangle', this.music);
      this.nextNote = now + (emergency ? .8 : 2.9 - proximity * 1.3);
    }
    if (emergency && now > this.nextBeep) { this.sound('alarm'); this.nextBeep = now + 2.4; }
    else if (!emergency && now > this.nextBeep) { this.tone(980, .1, .028); this.nextBeep = now + 5 + Math.random() * 3; }
    if(moving&&Number.isInteger(footfalls)){for(let i=0;i<footfalls;i++)this.sound('step',{running});this.stepClock=0;}
    else if (moving) { this.stepClock += dt; if (this.stepClock > (running ? .27 : .46)) { this.sound('step',{running}); this.stepClock = 0; } }
    else this.stepClock=0;
  }
  dispose() {
    if(this.disposed)return this.disposePromise;this.disposed=true;this.enabled=false;this.controlEpoch++;
    this.loadLifetime.abort();this.sampleController?.abort();this.sampleController=null;this.samplePromise=null;this.startPromise=null;this.stopAmbient();
    this.foley?.dispose();this.foley=null;for(const record of [...this.activeSynth])this.releaseSynth(record,true);
    for(const source of this.backgroundSources){source.onended=null;try{source.stop();}catch{}if('buffer'in source)try{source.buffer=null;}catch{}}this.backgroundSources.clear();
    for(const node of this.ownedNodes)disconnect(node);this.ownedNodes.clear();
    this.dialogueBuffers.clear();this.dialogueSizes.clear();this.dialogueBytes=0;this.dialogueTakes.clear();this.clinicalBuffers.clear();this.paChimeBuffer=null;for(const key of Object.keys(this.samples))delete this.samples[key];
    const ctx=this.ctx;this.ctx=null;this.master=null;this.music=null;this.lowpass=null;this.droneGain=null;
    try{this.disposePromise=Promise.resolve(this.output?this.output.setActive(this,false):ctx?.close()).catch(()=>{});}catch{this.disposePromise=Promise.resolve();}return this.disposePromise;
  }
}
