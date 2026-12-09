import {storyVoice} from './story-voices.js';
import pidgin from './nigeria-dialogue.json' with {type:'json'};
import nigeriaVoices from './nigeria-voice-manifest.json' with {type:'json'};
import {PAGE_NAMES,ORIGINAL_PAGE_NAMES} from './hospital-announcements.js';
import manifest from './country-voice-manifest.json' with {type:'json'};
import {dialogueKey,CONVERSATIONS,PATIENT_PAIN_LINES,CLINICAL_CONVERSATIONS} from './life-rules.js';
import {countryPatientLine} from './country-dialogue.js';
const localized=new Map();
for(const pair of CONVERSATIONS.patients)pair.forEach((text,i)=>localized.set(text,i?'wait-answer':'wait-question'));
localized.set(CONVERSATIONS.patients[2][0],'magazine-question');localized.set(CONVERSATIONS.patients[2][1],'magazine-answer');
for(const text of PATIENT_PAIN_LINES)localized.set(text,text.includes('head')?'dizzy':text.includes('sick')?'nausea':'pain');
for(const pairs of Object.values(CLINICAL_CONVERSATIONS))for(const pair of pairs)localized.set(pair[1],'pain');
localized.set('Oh, sorry. Excuse me.','apology');
export function resolveCountryVoice(bank,text,person={}){
 const country=person.voiceCountry||person.castCountry,gender=person.gender==='female'?'female':'male',baseKey=dialogueKey(text,gender),englishOnly=bank.mode?.startsWith('english-');
 const patient=person.voiceRole==='patient'&&!person.recruit,localId=!englishOnly&&patient&&localized.get(text),line=localId&&countryPatientLine(country,localId);
 const keys=[];if(country&&line)keys.push({key:`${country}/${gender}/patient-${line.id}`,caption:line.caption});
 if(country)keys.push({key:`${country}/${gender}/${baseKey}`,caption:text});keys.push({key:`english/${gender}/${baseKey}`,caption:text});
 for(const candidate of keys){const entry=bank.entries[candidate.key];if(!entry||englishOnly&&entry.language!=='en')continue;return{key:`countries/${candidate.key}`,caption:candidate.caption,spokenText:entry.text,language:entry.language};}return null;
}
const pageNames=PAGE_NAMES.nigeria;
export function nigerianCaption(text){
 const original=ORIGINAL_PAGE_NAMES;
 const index=pageNames.findIndex(name=>text.startsWith(name+','));
 if(index>=0){
   const name=original[index],caption=pidgin[text.replace(pageNames[index],name)];
   return caption?.replace(name,pageNames[index])||text;
 }
 const caption=pidgin[text];
 if(!caption)return text;
 const originalIndex=original.findIndex(name=>text.startsWith(name+','));
 return originalIndex<0?caption:caption.replace(original[originalIndex],pageNames[originalIndex]);
}
export function countryVoice(text,person={}){
 const country=person.voiceCountry||person.castCountry;
 if(country==='nigeria'&&person.voicePlayMode!=='other'){
   const caption=nigerianCaption(text),gender=person.gender==='female'?'female':'male';
   if(caption===text&&!(text in pidgin))return null;
   const key=`${gender}/${dialogueKey(caption,gender)}`,record=nigeriaVoices[key];
   return {key:record?`countries/nigeria-pidgin/${key}`:null,caption,spokenText:caption,language:'pcm-NG',fallbackLanguage:'en-NG',duration:record?.duration};
 }
 return storyVoice(text,person)||resolveCountryVoice(manifest,text,person);
}
