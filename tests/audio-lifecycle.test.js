import test from 'node:test';
import assert from 'node:assert/strict';
import {AudioOutput} from '../src/game/audio-output.js';
import {MenuMusic} from '../src/game/menu-music.js';
import {HospitalAudio,HOSPITAL_SAMPLE_FILES} from '../src/game/audio.js';
const SAMPLE_COUNT=Object.keys(HOSPITAL_SAMPLE_FILES).length;

const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
const buffer=(length=800)=>({length,numberOfChannels:1,sampleRate:8000,duration:length/8000});

function harness(t,{resumeGate=null}={}){
  const originals=Object.fromEntries(['window','SpeechSynthesisUtterance','fetch','setTimeout','clearTimeout'].map(key=>[key,globalThis[key]]));
  const h={contexts:[],owners:[],requests:[],spoken:[],timers:new Map(),timerId:0,fetchImpl:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)})};
  const parameter=()=>({value:0,setValueAtTime(value){this.value=value;},setTargetAtTime(value){this.value=value;},linearRampToValueAtTime(value){this.value=value;},exponentialRampToValueAtTime(value){this.value=value;}});
  class Context{
    constructor(){this.state='suspended';this.currentTime=1;this.sampleRate=8000;this.nodes=[];this.destination={};this.listener={};this.resumeCalls=0;this.closeCalls=0;this.decodeCalls=0;h.contexts.push(this);}
    node(kind){const node={kind,connections:[],gain:parameter(),frequency:parameter(),pan:parameter(),delayTime:parameter(),playbackRate:parameter(),stopCalls:0,connect(target){this.connections.push(target);},disconnect(){this.connections=[];},start(){this.started=true;},stop(){this.stopCalls++;},finish(){this.onended?.();}};this.nodes.push(node);return node;}
    createGain(){return this.node('gain');}createBiquadFilter(){return this.node('filter');}createPanner(){const node=this.node('panner');for(const key of ['positionX','positionY','positionZ'])node[key]=parameter();return node;}
    createOscillator(){return this.node('oscillator');}createBufferSource(){return this.node('source');}createConvolver(){return this.node('convolver');}createDelay(){return this.node('delay');}createStereoPanner(){return this.node('pan');}
    createBuffer(channels,length,rate){const data=Array.from({length:channels},()=>new Float32Array(length));return {numberOfChannels:channels,length,sampleRate:rate,duration:length/rate,getChannelData:index=>data[index]};}
    async resume(){this.resumeCalls++;if(resumeGate)await resumeGate.promise;if(this.state!=='closed')this.state='running';}
    async suspend(){if(this.state!=='closed')this.state='suspended';}
    async close(){this.closeCalls++;this.state='closed';}
    decodeAudioData(bytes){this.decodeCalls++;return this.decodeImpl?this.decodeImpl(bytes):Promise.resolve(buffer());}
  }
  globalThis.window={AudioContext:Context,speechSynthesis:{speaking:false,cancel(){},getVoices:()=>[],speak:utterance=>h.spoken.push(utterance)}};
  globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
  globalThis.fetch=(url,options)=>{h.requests.push({url,options});return h.fetchImpl(url,options);};
  globalThis.setTimeout=callback=>{const id=++h.timerId;h.timers.set(id,callback);return id;};
  globalThis.clearTimeout=id=>h.timers.delete(id);
  h.audio=()=>{const audio=new HospitalAudio({volume:.5,speech:true});h.owners.push(audio);return audio;};
  h.runTimers=()=>{for(const [id,callback]of [...h.timers]){h.timers.delete(id);callback();}};
  t.after(async()=>{for(const audio of h.owners)await audio.dispose();for(const [key,value]of Object.entries(originals)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}});
  return h;
}

test('Concurrent and repeated starts share one background graph and one sample load',async t=>{
  const h=harness(t),audio=h.audio();await Promise.all([audio.start(),audio.start(),audio.start()]);
  const ctx=audio.ctx,nodeCount=ctx.nodes.length,loads=h.requests.length;
  assert.equal(h.contexts.length,1);assert.equal(audio.backgroundSources.size,4);assert.equal(loads,SAMPLE_COUNT);
  for(let i=0;i<8;i++){audio.pause(true);audio.pause(false);await audio.start();}
  assert.equal(ctx.nodes.length,nodeCount);assert.equal(h.requests.length,loads);assert.equal(audio.backgroundSources.size,4);
});

test('A late resume cannot undo a newer pause or resurrect a disposed audio owner',async t=>{
  const resumeGate=deferred(),h=harness(t,{resumeGate}),audio=h.audio(),starting=audio.start(),ctx=audio.ctx;
  audio.pause(true);resumeGate.resolve();await starting;
  assert.equal(audio.enabled,false);assert.equal(ctx.state,'suspended');assert.equal(h.requests.length,0);
  await audio.dispose();await audio.start();assert.equal(h.contexts.length,1);assert.equal(ctx.closeCalls,1);
});

test('Disposal during resume releases sources even before startup can finish',async t=>{
  const resumeGate=deferred(),h=harness(t,{resumeGate}),audio=h.audio(),starting=audio.start(),ctx=audio.ctx;
  await audio.dispose();resumeGate.resolve();await starting;
  assert.equal(audio.ctx,null);assert.equal(audio.enabled,false);assert.equal(h.requests.length,0);
  assert.equal(ctx.closeCalls,1);assert.ok(ctx.nodes.filter(n=>['oscillator','source'].includes(n.kind)).every(n=>n.stopCalls===1));
  assert.ok(ctx.nodes.every(n=>n.connections.length===0));
});

test('Disposal aborts every sample request and ignores a fetch implementation that completes anyway',async t=>{
  const h=harness(t),gates=[];h.fetchImpl=()=>{const gate=deferred();gates.push(gate);return gate.promise;};
  const audio=h.audio(),starting=audio.start();await flush();const ctx=audio.ctx;
  assert.equal(gates.length,SAMPLE_COUNT);await audio.dispose();assert.ok(h.requests.every(request=>request.options.signal.aborted));
  for(const gate of gates)gate.resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)});await starting;
  assert.equal(ctx.decodeCalls,0);assert.deepEqual(Object.keys(audio.samples),[]);assert.equal(audio.samplePromise,null);assert.equal(audio.ctx,null);
});

test('A noncancelable sample decode finishing after disposal cannot refill the released sample bank',async t=>{
  const h=harness(t),audio=h.audio(),starting=audio.start(),gates=[],ctx=audio.ctx;
  ctx.decodeImpl=()=>{const gate=deferred();gates.push(gate);return gate.promise;};await flush();
  assert.equal(gates.length,SAMPLE_COUNT);await audio.dispose();for(const gate of gates)gate.resolve(buffer());await starting;
  assert.deepEqual(Object.keys(audio.samples),[]);assert.equal(audio.samplePromise,null);assert.equal(audio.ctx,null);assert.equal(ctx.closeCalls,1);
});

test('Delayed reload and alarm effects are removed at pause and cannot spill into a resumed mission',async t=>{
  const h=harness(t),audio=h.audio();await audio.start();audio.sound('reload');audio.sound('alarm');
  assert.equal(h.timers.size,2);audio.pause(true);assert.equal(h.timers.size,0);assert.equal(audio.timers.size,0);
  audio.pause(false);const count=audio.ctx.nodes.length;h.runTimers();assert.equal(audio.ctx.nodes.length,count);
});

test('Completed synthesized one-shots disconnect their full graph and release sample buffers',async t=>{
  const h=harness(t),audio=h.audio();await audio.start();audio.noise(.1,.2);audio.tone(500,.1,.1);
  const records=[...audio.activeSynth];assert.equal(records.length,2);
  for(const record of records){const nodes=[...record.nodes];record.source.finish();assert.ok(nodes.every(node=>node.connections.length===0));assert.equal(record.source.onended,null);if(record.source.kind==='source')assert.equal(record.source.buffer,null);}
  assert.equal(audio.activeSynth.size,0);
});

test('A failed dialogue request cannot trigger fallback speech after mission teardown',async t=>{
  const h=harness(t),audio=h.audio();await audio.start();const gate=deferred();h.fetchImpl=()=>gate.promise;
  const speaking=audio.dialogue('Excuse me.',{gender:'female'},.7);audio.stopAmbient();gate.reject(Error('Network failure'));await speaking;
  assert.equal(h.spoken.length,0);assert.equal(audio.activeSamples.size,0);assert.equal(audio.dialogueBuffers.size,0);assert.equal(audio.dialogueRequests.size,0);
});

test('A voice decode completing after pause and resume stays canceled',async t=>{
  const h=harness(t),audio=h.audio();await audio.start();const gate=deferred();audio.ctx.decodeImpl=()=>gate.promise;
  const speaking=audio.dialogue('Please wait outside.',{gender:'female'},.7);await flush();
  audio.pause(true);audio.pause(false);gate.resolve(buffer());await speaking;
  assert.equal(audio.activeSamples.size,0);assert.equal(audio.dialogueBuffers.size,0);assert.equal(audio.dialogueBytes,0);assert.equal(h.spoken.length,0);
});

test('Failed voice loads are retryable rather than permanently cached failures',async t=>{
  const h=harness(t),audio=h.audio();await audio.start();let attempts=0;
  h.fetchImpl=async()=>({ok:++attempts>2,arrayBuffer:async()=>new ArrayBuffer(1)});
  for(let i=0;i<3;i++)await audio.dialogue('Excuse me.',{gender:'female'},.7);
  assert.equal(attempts,3);assert.equal(h.spoken.length,2);assert.equal(audio.activeSamples.size,1);assert.equal(audio.dialogueBuffers.size,1);
});

test('Decoded dialogue uses a bounded LRU while preserving in-flight request sharing',async t=>{
  const h=harness(t),audio=h.audio();await audio.start();audio.ctx.decodeImpl=async()=>buffer(512*1024);audio.sampleNodes=()=>null;
  for(let i=0;i<12;i++)await audio.dialogue(`Distinct patient line ${i}`,{gender:'male'},.5);
  assert.ok(audio.dialogueBytes<=8*1024*1024);assert.ok(audio.dialogueBuffers.size<=4);assert.equal(audio.dialogueRequests.size,0);
  const key=[...audio.dialogueBuffers.keys()].at(-1),requests=h.requests.length;
  await Promise.all([audio.dialogueBuffer(key,audio.ctx),audio.dialogueBuffer(key,audio.ctx)]);assert.equal(h.requests.length,requests);
  await audio.dispose();assert.equal(audio.dialogueBytes,0);assert.equal(audio.dialogueBuffers.size,0);assert.equal(audio.dialogueTakes.size,0);
});

test('Concurrent unique voice loads are bounded and canceled without later playback',async t=>{
  const h=harness(t),audio=h.audio();await audio.start();const gates=[];h.fetchImpl=()=>{const gate=deferred();gates.push(gate);return gate.promise;};
  const requests=Array.from({length:30},(_,i)=>audio.dialogue(`Pending line ${i}`,{gender:'male'},.5));
  assert.equal(gates.length,8);assert.equal(audio.dialogueRequests.size,8);audio.stopAmbient();
  for(const gate of gates)gate.resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)});await Promise.all(requests);
  assert.equal(audio.dialogueRequests.size,0);assert.equal(audio.dialogueBuffers.size,0);assert.equal(audio.activeSamples.size,0);assert.equal(h.spoken.length,0);
});

test('Inactive ambient loops are stopped and active loops follow their current floor and position',async t=>{
  const h=harness(t),audio=h.audio();await audio.start();audio.ambientSample('newborn','newborn',{x:1,y:1,z:2,floor:0},.5);
  const record=audio.ambientChannels.get('newborn');audio.ambientSample('newborn','newborn',{x:7,y:1,z:8,floor:1},.4);
  assert.equal(record.floor,1);assert.equal(record.panner.positionX.value,7);assert.equal(record.panner.positionZ.value,8);
  audio.ambientSample('newborn','newborn',{x:7,y:1,z:8,floor:1},0);
  assert.equal(record.source.stopCalls,1);assert.equal(record.source.buffer,null);assert.equal(audio.ambientChannels.size,0);assert.equal(audio.activeSamples.size,0);
});

test('Bursts of effects are bounded and disconnected without waiting for browser ended events',async t=>{
  const h=harness(t),audio=h.audio();await audio.start();
  for(let i=0;i<90;i++){audio.tone(500);audio.playSample('cough',{x:0,y:1,z:0},.5);audio.foley.play('shot');}
  assert.equal(audio.activeSynth.size,32);assert.equal(audio.activeSamples.size,24);assert.equal(audio.foley.active.size,18);
  const sourceCount=audio.ctx.nodes.filter(node=>['source','oscillator'].includes(node.kind)&&node.connections.length).length;
  assert.equal(sourceCount,4+32+24+18);audio.stopAmbient();
  assert.equal(audio.activeSynth.size,0);assert.equal(audio.activeSamples.size,0);assert.equal(audio.foley.active.size,0);
  assert.equal(audio.ctx.nodes.filter(node=>['source','oscillator'].includes(node.kind)&&node.connections.length).length,4);
});

test('Repeated disposal synchronously disconnects foley, samples, effects and background resources',async t=>{
  const h=harness(t),audio=h.audio();await audio.start();const ctx=audio.ctx,foley=audio.foley;
  audio.sound('step');audio.sound('reload');audio.tone(440);audio.playSample('cough',{x:0,y:1,z:0},.5);
  await audio.dialogue('Can I help you?',{gender:'female'},.7);
  const sources=ctx.nodes.filter(node=>['source','oscillator'].includes(node.kind));
  await audio.dispose();await audio.dispose();h.runTimers();
  assert.equal(ctx.closeCalls,1);assert.ok(sources.every(source=>source.stopCalls>0));assert.ok(ctx.nodes.every(node=>node.connections.length===0));
  assert.equal(audio.ctx,null);assert.equal(audio.activeSamples.size,0);assert.equal(audio.activeSynth.size,0);assert.equal(audio.backgroundSources.size,0);assert.equal(audio.ownedNodes.size,0);assert.equal(audio.timers.size,0);assert.equal(audio.dialogueBuffers.size,0);assert.equal(audio.dialogueBytes,0);assert.deepEqual(Object.keys(audio.samples),[]);
  assert.equal(foley.nodes.length,0);assert.equal(foley.active.size,0);assert.equal(foley.ctx,null);assert.deepEqual(foley.buffers,{});assert.equal(foley.play('step'),false);
  const count=ctx.nodes.length;audio.sound('alarm');audio.speak('Late speech');audio.announce('Late announcement');await audio.start();h.runTimers();assert.equal(ctx.nodes.length,count);assert.equal(h.spoken.length,0);assert.equal(h.contexts.length,1);
});

test('resuming during pending sample downloads restores audio without creating a second graph',async t=>{
  const h=harness(t),gates=[];h.fetchImpl=()=>{const gate=deferred();gates.push(gate);return gate.promise;};
  const audio=h.audio(),starting=audio.start();await flush();const ctx=audio.ctx,nodeCount=ctx.nodes.length;
  audio.pause(true);const resumed=audio.start();await flush();assert.equal(audio.enabled,true);assert.equal(ctx.state,'running');assert.equal(ctx.nodes.length,nodeCount);assert.equal(audio.master.gain.value,.5*.45);assert.equal(h.contexts.length,1);
  for(const gate of gates)gate.resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)});await Promise.all([starting,resumed]);assert.equal(h.requests.length,SAMPLE_COUNT);
});

test('a sound-download deadline aborts stalled requests and releases the pending start',async t=>{
  const h=harness(t);h.fetchImpl=()=>new Promise(()=>{});const audio=h.audio(),starting=audio.start();await flush();assert.equal(h.requests.length,SAMPLE_COUNT);
  h.runTimers();await starting;assert.ok(h.requests.every(request=>request.options.signal.aborted));assert.equal(audio.samplePromise,null);assert.equal(audio.startPromise,null);assert.equal(audio.samples.cough,undefined);
});


test('flight recording sources are released on interruption and arrival cues do not create permanent nodes',async t=>{
 const h=harness(t),audio=h.audio();await audio.start();
 for(let i=0;i<20;i++){const record=audio.flight({elapsed:i*.1});assert.ok(record);assert.equal(record.source.loop,true);assert.equal(record.source.buffer,audio.samples['flight-airplane']);audio.releaseSynth(record,true);assert.equal(record.source.buffer,null);assert.equal(record.nodes.length,0);assert.equal(audio.activeSynth.size,0);}
 audio.flightArrival();assert.equal(audio.activeSynth.size,2);for(const record of [...audio.activeSynth])record.source.finish();assert.equal(audio.activeSynth.size,0);
 audio.pause(true);assert.equal(audio.flight(),null);
});

test('all eight stalled voice loads expire, clear their slots and allow a clean retry',async t=>{
 const h=harness(t),audio=h.audio();await audio.start();await flush();const available=h.fetchImpl;h.fetchImpl=()=>new Promise(()=>{});
 const pending=Array.from({length:8},(_,i)=>audio.dialogueBuffer(`stalled-${i}`,audio.ctx).catch(error=>error));assert.equal(audio.dialogueRequests.size,8);assert.equal(audio.dialogueBuffer('ninth',audio.ctx),null);h.runTimers();await Promise.all(pending);assert.equal(audio.dialogueRequests.size,0);assert.equal(audio.dialogueBuffers.size,0);assert.equal(h.timers.size,0);h.fetchImpl=available;assert.ok(await audio.dialogueBuffer('stalled-0',audio.ctx));assert.equal(audio.dialogueRequests.size,0);assert.equal(h.timers.size,0);
});
test('a distressed actor sample follows the actor rather than retaining an old world position',async t=>{
 const h=harness(t),audio=h.audio();await audio.start();await flush();const n={id:'jamie',pos:{x:1,y:0,z:2}},record=audio.distress({gender:'male'},{x:1,y:1.5,z:2,floor:0},.9,n);assert.ok(record);assert.equal(record.panner.refDistance,6);n.pos.x=10;n.pos.z=12;audio.setListener({x:9,y:1.7,z:12},{x:0,y:0,z:1},0);assert.equal(record.panner.positionX.value,10);assert.equal(record.panner.positionY.value,1.5);assert.equal(record.panner.positionZ.value,12);audio.releaseSample(record,true);assert.ok(!audio.activeSamples.has(record));assert.equal(record.source.onended,null);
});

test('muted menu and mission defer opening the device until sound is enabled',async t=>{
  const h=harness(t),output=new AudioOutput(),settings={volume:0,speech:true};
  const menu=new MenuMusic(settings,output),audio=new HospitalAudio(settings,output);
  menu.unlock();await audio.start();audio.pause(true);audio.pause(false);
  assert.equal(h.contexts.length,0);
  settings.volume=.5;
  audio.setSettings(settings);await audio.start();
  assert.equal(h.contexts.length,1);
  assert.equal(audio.ctx.state,'running');
  menu.dispose();await audio.dispose();await output.dispose();
});

test('menu and replacement engines share a single output and pause independently',async t=>{
  const h=harness(t),output=new AudioOutput(),settings={volume:.5,speech:true};
  const previousDocument=globalThis.document;
  globalThis.document={hidden:false};
  t.after(()=>{if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;});
  const menu=new MenuMusic(settings,output),first=new HospitalAudio(settings,output);
  menu.unlock();await first.start();
  assert.equal(first.ctx,menu.ctx);
  first.pause(true);assert.equal(menu.ctx.state,'running');
  menu.setActive(false);assert.equal(menu.ctx.state,'suspended');
  await first.dispose();
  const next=new HospitalAudio(settings,output);await next.start();
  assert.equal(next.ctx,menu.ctx);
  assert.equal(h.contexts.length,1);
  menu.dispose();assert.equal(next.ctx.state,'running');
  await next.dispose();await output.dispose();
  assert.equal(h.contexts[0].closeCalls,1);
});
