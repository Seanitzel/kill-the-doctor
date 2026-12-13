<script setup>
import {clockText} from './game/time-format.js';
import {computed,useId} from 'vue';import{ChevronLeft,ChevronRight,ShieldCheck,Video,Clock,Check,X,Scissors,MoveUpRight,Activity,Square,Hand}from'lucide-vue-next';import{INSTRUMENTS,RECORDING_SECONDS}from'./game/china-rules.js';
const props=defineProps({state:Object,engine:Object,instruments:Boolean});const time=s=>clockText(s,true);
const expanded = defineModel('expanded',{type:Boolean,default:true});
const checklistId = useId();
const shortChecks=['Spoon','Locks','ID','Camera','Keys','Uniform'];
function equipmentKey(event){const index=['KeyA','KeyB','KeyC','KeyD','KeyE','KeyF','KeyG','KeyH'].indexOf(event.code);if(index>=0&&index<equipment.value.length&&!event.repeat){event.preventDefault();props.engine.objectives.china.chooseInstrument(equipment.value[index].id);}}
const equipment=computed(()=>props.state.instruments||INSTRUMENTS.slice(0,4));
const selected=computed(()=>equipment.value.find(t=>t.id===props.state.selectedInstrument));
const flags=computed(()=>[['Spoon collected',props.state.hasSpoon],['Office locked',props.state.sealed],['ID badge',props.state.badge],['Camera packed',props.state.camera],['Basement pass',props.state.basementKeys],['Scrubs / cap / mask',props.state.disguised]]);
</script>
<template>
 <div v-if="!instruments" class="checklist-dock">
  <button class="checklist-toggle" type="button" :aria-controls="checklistId" :aria-expanded="expanded"
    :aria-label="expanded ? 'Collapse checklist' : 'Expand checklist'" @click.stop="expanded=!expanded">
    <ChevronLeft v-if="expanded" :size="18" aria-hidden="true"/>
    <ChevronRight v-else :size="18" aria-hidden="true"/>
  </button>
  <aside v-show="expanded" :id="checklistId" class="china-status" aria-label="Disguise &amp; Evidence checklist"><header><ShieldCheck :size="15"/> STOLEN IDENTITY <span v-if="!state.poisoned"><Clock :size="12"/> COVER {{time(state.arrival)}}</span></header><p class="china-break"><b>{{state.breakState}}</b><span v-if="state.doctorTiming?.away" class="doctor-away-timer">Away {{time(state.doctorTiming.awaySeconds)}} · {{state.doctorTiming.returning?'Returning':'Returns'}} ≈{{time(state.doctorTiming.returnSeconds)}}</span><span v-if="!state.poisoned">{{state.coffeePrepared?'Coffee prepared · leave unseen':`Coffee ${state.mixedSeconds}/30s · ${state.mixing?'USE or walk to stop':'USE at the cup'}`}}</span></p><div class="china-checks"><span v-for="([label,done],index) in flags" :key="label" :class="{done}" :title="label" :aria-label="`${label}: ${done?'complete':'not yet complete'}`"><Check v-if="done" :size="11"/><i v-else></i><em class="check-full">{{label}}</em><em class="check-short">{{shortChecks[index]}}</em></span></div><button v-if="state.nearDrawers&&state.openDrawers?.includes(state.nearDrawers)" class="close-office-drawers" @pointerdown.stop @pointerup.stop @click.stop="engine.objectives.china.setDrawers(state.nearDrawers,false)">Close {{state.nearDrawers}} drawers</button><div v-if="state.recordings.length||state.disguised" class="china-record-status"><Video :size="13"/> VIDEO ANGLES {{state.recordings.length}}/3 <b>{{state.mistakes}}/2 mistakes</b></div><p v-if="state.recording">Recording {{Math.round(state.progress/RECORDING_SECONDS*100)}}% · Hold a clear angle. Each angle also needs one correct equipment handover.</p><p v-if="state.verification" role="alert">Your cover is blown. The doctors make you remove your mask.</p></aside>
 </div>
 <div v-if="state.order&&!instruments" class="china-order" role="status"><Hand :size="17"/><div><b>“Pass me the {{state.order.name.toLowerCase()}}, please.”</b><small>Equipment cart · {{state.order.seconds}}s · {{2-state.mistakes}} mistakes remaining</small></div></div>
 <section v-if="instruments" class="instrument-selector" aria-label="Medical equipment selection" @pointerdown.stop @pointerup.stop @click.stop @keydown.stop="equipmentKey"><header><div><span>ASSIST THE OPERATING TEAM</span><h2>{{state.order?'Choose the requested instrument':'Inspect the instruments'}}</h2></div><button aria-label="Step back from equipment" @click="engine.objectives.china.closeInstruments()"><X :size="20"/></button></header><p>The hospital is still running. {{state.order?`${state.order.seconds}s to respond. Two mistakes expose your identity.`:'Choose an instrument to hold. A doctor will request equipment shortly.'}}</p><div class="instrument-choices"><button v-for="(tool,i) in equipment" :key="tool.id" :disabled="state.verification" :class="{selected:state.selectedInstrument===tool.id}" :aria-pressed="state.selectedInstrument===tool.id" @click="engine.objectives.china.chooseInstrument(tool.id)"><strong>{{tool.letter}}</strong><Scissors v-if="i===0" :size="28"/><MoveUpRight v-else-if="i===1" :size="28"/><Activity v-else-if="i===2" :size="28"/><Square v-else :size="28"/><span>Instrument {{tool.letter}}</span></button></div><p v-if="selected" class="selected-equipment" role="status">Selected: <strong>{{selected.letter}}</strong><button v-if="state.order" @click="engine.objectives.china.chooseInstrument(selected.id)">Hand over selected equipment</button><span v-else> · Ready for the next request.</span></p><footer><b>{{state.mistakes}} / 2 incorrect</b><span>{{state.correct}} correct handovers · {{state.recordings.length}}/3 video angles secured</span></footer></section>
</template>
<style>
.close-office-drawers{pointer-events:auto;min-height:36px;margin-top:10px;padding:7px 12px;border:1px solid #9bbcca;background:#244959;color:#e0f3fb;border-radius:4px;cursor:pointer}

.china-status{position:absolute;z-index:19;top:153px;left:34px;width:310px;background:#0b202de8;border:1px solid #87aec544;padding:12px 15px;border-radius:5px;font-size:11px;pointer-events:none}.china-status header{display:flex;gap:8px;align-items:center;font:10px var(--mono);letter-spacing:1px;color:#b3d9e8}.china-status header>span{margin-left:auto;display:flex;gap:4px;align-items:center;color:#efd6a6}.china-checks{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:12px;color:#8da5b5}.china-checks span{display:flex;align-items:center;gap:5px}.china-checks i{width:9px;height:9px;border:1px solid #637f92}.china-checks .done{color:#b5e0d2}.china-record-status{display:flex;gap:7px;align-items:center;border-top:1px solid #88adbe33;padding-top:10px;margin-top:10px;font-size:10px}.china-record-status b{font-weight:400;margin-left:auto;color:#edbf8a}.china-break{display:grid;gap:4px}.china-break b{text-transform:uppercase;color:#d5efff;font-size:10px}.china-status p{font-size:11px;line-height:1.5;margin:9px 0 0;color:#b5d9e8}.china-order{position:absolute;z-index:21;top:154px;right:34px;max-width:340px;background:#192d3af5;border:1px solid #dbb77d77;border-radius:5px;display:flex;gap:10px;padding:12px 15px;pointer-events:none}.china-order b{font-size:12px;font-weight:500}.china-order small{display:block;font:10px var(--mono);margin-top:8px;color:#e7c997}.instrument-selector{position:absolute;z-index:40;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(760px,95vw);max-height:85dvh;overflow:auto;padding:20px;background:#0c202cf5;border:1px solid #88b3cc88;border-radius:9px;pointer-events:auto;touch-action:pan-y}.instrument-selector header{display:flex;justify-content:space-between;gap:10px}.instrument-selector header span{font:10px var(--mono);letter-spacing:1px;color:#91bdd3}.instrument-selector h2{font-size:22px;margin:5px 0}.instrument-selector p{font-size:12px;color:#bacbd3}.instrument-choices{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.instrument-choices button{display:grid;justify-items:center;gap:10px;border:1px solid #a3c8dc55;padding:14px 9px;background:#28455466;border-radius:6px}.instrument-choices button strong{font:15px var(--mono);justify-self:start;color:#a6d0e3}.instrument-choices button span{font-size:12px}.instrument-choices button.selected{border-color:#bee9ed;background:#396f7d}.selected-equipment button{display:block;margin-top:10px;padding:10px 15px;border:1px solid #a2cad9;background:#355f70}.instrument-choices button:disabled{opacity:.45}.instrument-selector footer{display:flex;gap:12px;justify-content:space-between;margin-top:14px;font:10px var(--mono);color:#b4cbd7}.instrument-selector footer b{color:#eac38d}
@media(max-height:580px){.china-status{top:112px;left:18px;width:252px;padding:9px 11px;font-size:10px}.china-checks{gap:6px;margin-top:8px}.china-status header{font-size:9px}.china-order{top:110px;right:18px;max-width:290px}.china-order b{font-size:11px}.instrument-selector{bottom:12px;padding:14px;width:min(680px,92vw)}.instrument-selector h2{font-size:19px}.instrument-choices button{padding:9px}.instrument-choices button svg{width:22px;height:22px}.instrument-selector p{margin:5px 0 10px}.china-status p{font-size:9px}}
.game-shell:has(.instrument-selector) .hud-top,.game-shell:has(.instrument-selector) .hud-bottom,.game-shell:has(.instrument-selector) .reticle,.game-shell:has(.instrument-selector) .interaction-prompt,.game-shell:has(.instrument-selector) .ambient-caption,.game-shell:has(.instrument-selector) .announcement{display:none}.game-shell.in-game .instrument-selector,.game-shell.in-game .instrument-selector *{touch-action:pan-y}.evidence-photos video{width:100%;max-height:210px;background:#0b1921}
@media(max-width:600px) and (orientation:portrait){.china-status{top:190px;left:16px;width:260px}.china-order{top:315px;left:16px;right:16px;max-width:unset}.instrument-choices{grid-template-columns:1fr 1fr}.instrument-selector{max-height:80dvh}}
</style>

<style>

.mission-status-stack{position:absolute;z-index:22;top:153px;left:34px;width:352px;pointer-events:none;display:flex;flex-direction:column;gap:8px}.mission-status-stack .china-status{position:static;width:auto}.contamination-card{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:10px 12px;background:#19383aee;border:1px solid #bad5a499;border-radius:5px;color:#e3edca;font:10px var(--mono)}.contamination-card small{flex-basis:100%;font:10px sans-serif;color:#ccd9ba}.contamination-card span{margin-left:auto}.doctor-away-timer{color:#dce9b7!important;font:11px var(--mono)}
@media(max-height:580px){.mission-status-stack{top:112px;left:18px;width:296px}.mission-status-stack .china-status{padding:9px 11px}.contamination-card{padding:7px;font-size:9px}}
@media(max-width:600px) and (orientation:portrait){.mission-status-stack{top:190px;left:16px;width:min(304px,calc(100vw - 32px))}}
</style>
<style>

.china-checks em{font-style:normal}.china-checks .check-short{display:none}
@media(max-height:580px) and (min-width:600px){.mission-status-stack .china-status header{font-size:8px;letter-spacing:.5px;white-space:nowrap}.mission-status-stack .china-checks{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;font-size:8px}.mission-status-stack .china-status p{font-size:9px;line-height:1.4}.china-checks .check-full{display:none}.china-checks .check-short{display:inline}}
</style>

<style>

.checklist-dock {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}
.checklist-dock .china-status {
  flex: 1;
  min-width: 0;
}
.checklist-toggle {
  display: grid;
  place-items: center;
  flex: 0 0 40px;
  min-height: 44px;
  border: 1px solid #87aec580;
  border-radius: 6px;
  background: #0b202df0;
  color: #d5efff;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
}
.checklist-toggle:focus-visible {
  outline: 2px solid #c3e8ff;
  outline-offset: 2px;
}
.covert-stack{position:absolute;left:32px;top:157px;width:330px;display:flex;flex-direction:column;gap:8px;pointer-events:none}.covert-stack .covert-status{position:static;max-width:none;flex-wrap:wrap;line-height:1.5}
@media(max-height:600px){.covert-stack{left:24px;top:108px;width:250px}}
@media(max-width:600px){.covert-stack{left:15px;top:118px;width:220px}}
</style>
