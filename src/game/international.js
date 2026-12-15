import {STORY_MISSIONS} from './story-missions.js';
// Fictional hospitals and characters. Coordinates only locate the travel animation.
export const LEGACY_COUNTRIES=[
 ['france','France','Paris',48.9,2.3,'Velmoraine','#728ca7','Dr. Camille Laurent','female'],
 ['nigeria','Nigeria','Lagos',6.5,3.4,'Avelune','#538b82','Dr. Adaeze Okafor','female'],
 ['china','China','Shanghai',31.2,121.5,'Linthaven','#3a6985','Dr. Wei Shen','male'],
 ['japan','Japan','Tokyo',35.7,139.7,'Orivelle','#ac8e9d','Dr. Ren Takahashi','male'],
 ['israel','Israel','Tel Aviv',32.1,34.8,'Nhalewick','#7b9caf','Dr. Noa Ben-Ami','female'],
 ['india','India','Mumbai',19.1,72.9,'Serevane','#b69a6c','Dr. Priya Mehta','female'],
 ['italy','Italy','Rome',41.9,12.5,'Valedrisse','#999a77','Dr. Luca Moretti','male'],
 ['germany','Germany','Berlin',52.5,13.4,'Eldervoss','#6a9096','Dr. Anika Weber','female'],
 ['congo','Congo','Brazzaville',-4.3,15.3,'Lumerive','#619d8b','Dr. Patrice Mbala','male'],
 ['canada','Canada','Toronto',43.7,-79.4,'Caelwick','#7d8da7','Dr. Amara Desjardins','female'],
 ['england','England','London',51.5,-.1,'Brindleve','#8c959a','Dr. Oliver Ashford','male'],
 ['america','America','New York',40.7,-74,'Veylcrest','#648fbb','Dr. Elena Brooks','female'],
 ['spain','Spain','Madrid',40.4,-3.7,'Solmirelle','#b4977a','Dr. Ines Navarro','female'],
 ['brazil','Brazil','São Paulo',-23.6,-46.6,'Aurivane','#68a29a','Dr. Rafael Costa','male'],
 ['kenya','Kenya','Nairobi',-1.3,36.8,'Elunara','#a6a06d','Dr. Wanjiku Kamau','female'],
 ['morocco','Morocco','Casablanca',33.6,-7.6,'Merivane','#b49a83','Dr. Youssef El Amrani','male'],
 ['pakistan','Pakistan','Karachi',24.9,67,'Tiravelle','#6f9e92','Dr. Sana Qureshi','female'],
 ['ireland','Ireland','Dublin',53.3,-6.3,'Dunavelle','#81a294','Dr. Cian O’Connell','male'],
 ['south-africa','South Africa','Cape Town',-33.9,18.4,'Asterweft','#9b89aa','Dr. Naledi Mokoena','female'],
 ['sudan','Sudan','Port Sudan',19.6,37.2,'Sorelvane','#b19c85','Dr. Samir Idris','male'],
].map(([id,name,city,lat,lon,hospital,accent,doctor,gender],index)=>({id,name,city,lat,lon,hospital,accent,doctor,gender,index}));
const additions=[['russia','Russia','Moscow',55.75,37.62,'Eldervoss','#71849e','Dr. Elena Morozova','female'],['venezuela','Venezuela','Caracas',10.48,-66.9,'Aurivane','#ad896d','Dr. Lucia Montoya','female'],['romania','Romania','Bucharest',44.43,26.1,'Merivane','#b39b73','Dr. Andrei Ionescu','male'],['uganda','Uganda','Kampala',.35,32.58,'Elunara','#6fa6aa','Dr. Amina Namutebi','female']].map(([id,name,city,lat,lon,hospital,accent,doctor,gender])=>({id,name,city,lat,lon,hospital,accent,doctor,gender}));
export const COUNTRIES=Object.keys(STORY_MISSIONS).map((id,index)=>({...([...LEGACY_COUNTRIES,...additions].find(c=>c.id===id)),index}));
export const DEFAULT_HOSPITAL=Object.freeze({id:'default',name:'Nhalewick',hospital:'Nhalewick',city:'Northline',doctor:'Dr. Elias Voss',gender:'male',accent:'#567989',index:0,default:true});
export const countryId=id=>({egypt:'romania',somalia:'uganda'}[id]||id);
export function completedCountries(save){
 if(Array.isArray(save.completedCountryIds))return COUNTRIES.filter(c=>save.completedCountryIds.map(countryId).includes(c.id)).map(c=>c.id);
 const count=Math.min(COUNTRIES.length,Math.max(0,Math.floor(Number(save.campaignCompleted??save.completed)||0)));return COUNTRIES.slice(0,count).map(c=>c.id);
}
export function campaignProgress(save){return completedCountries(save).length;}
export function campaignLevel(save){return save.playMode==='freestyle'?Math.max(1,(save.freeplayCompleted||0)+1):Math.max(1,(countryFor(save)?.index||0)+1);}
export function countryFor(save){
 if(save.playMode==='freestyle')return COUNTRIES.find(c=>c.id===countryId(save.freeplayCountryId))||DEFAULT_HOSPITAL;
 if(save.storyReplayId)return COUNTRIES.find(c=>c.id===countryId(save.storyReplayId))||COUNTRIES[0];
 const completed=completedCountries(save);
 return pendingFlight(save)?.to||COUNTRIES.find(c=>!completed.includes(c.id))||COUNTRIES.at(-1);
}

// Authoring builds can inspect all hospitals while player builds follow Story progression.
export const STORY_EXPLORATION_UNLOCKED=Boolean(
 (import.meta.env?.DEV&&import.meta.env.VITE_KTD_PLAYER_MODE!=='1')||import.meta.env?.MODE==='native-test'
);
export function storyCountries(save,exploreStory=STORY_EXPLORATION_UNLOCKED){
 if(exploreStory)return COUNTRIES;
 const completed=completedCountries(save);
 const next=COUNTRIES.find(c=>!completed.includes(c.id));
 return COUNTRIES.filter(c=>c===next||completed.includes(c.id));
}
export function unlockedCountries(save){return COUNTRIES.filter(c=>completedCountries(save).includes(c.id));}
export function setPlayMode(save,mode,id,exploreStory){
 if(!['story','freestyle'].includes(mode))return false;
 id=countryId(id);
 const available=mode==='story'?storyCountries(save,exploreStory):unlockedCountries(save);
 if(id&&!(mode==='freestyle'&&id==='default')&&!available.some(c=>c.id===id))return false;
 save.playMode=mode;
 save.storyReplayId=mode==='story'&&id?id:null;
 if(mode==='freestyle')save.freeplayCountryId=id&&id!=='default'?id:null;
 else if(id)save.countryId=id;
 save.activeAssignment=null;
 return true;
}
export function migrateInternational(data,exploreStory){
 data={...data,countryId:countryId(data.countryId),storyReplayId:countryId(data.storyReplayId),freeplayCountryId:countryId(data.freeplayCountryId),completedCountryIds:Array.isArray(data.completedCountryIds)?data.completedCountryIds.map(countryId):data.completedCountryIds,pendingTravel:data.pendingTravel?{from:countryId(data.pendingTravel.from),to:countryId(data.pendingTravel.to)}:null};
 const count=Math.min((data.internationalVersion>=3?COUNTRIES:LEGACY_COUNTRIES).length,Math.max(0,Math.floor(Number(data.campaignCompleted??data.completed)||0))),oldOrder=[LEGACY_COUNTRIES[1],LEGACY_COUNTRIES[0],...LEGACY_COUNTRIES.slice(2)];
 const ids=Array.isArray(data.completedCountryIds)?completedCountries(data):((data.internationalVersion||0)>=3?COUNTRIES:(data.internationalVersion||0)>=2?LEGACY_COUNTRIES:oldOrder).slice(0,count).filter(c=>COUNTRIES.some(n=>n.id===c.id)).map(c=>c.id);
 const country=COUNTRIES.find(c=>c.id===data.countryId&&ids.includes(c.id));
 const pending=data.pendingTravel,valid=pending&&COUNTRIES.some(c=>c.id===pending.from)&&COUNTRIES.some(c=>c.id===pending.to)&&pending.from!==pending.to;
 return {internationalVersion:3,completedCountryIds:data.completedCountryIds===null&&count===0?null:ids,campaignCompleted:data.campaignCompleted===null&&count===0?null:ids.length,storyReplayId:storyCountries({completedCountryIds:ids},exploreStory).find(c=>c.id===data.storyReplayId)?.id||null,playMode:data.playMode==='freestyle'?'freestyle':'story',freeplayCountryId:COUNTRIES.some(c=>c.id===data.freeplayCountryId&&ids.includes(c.id))?data.freeplayCountryId:data.freeplayCountryId===undefined&&data.playMode==='freestyle'?country?.id||null:null,countryId:country?.id||COUNTRIES[0].id,pendingTravel:valid?{from:pending.from,to:pending.to}:null,countryAttempts:COUNTRIES.map((country,i)=>{const previous=(data.internationalVersion||0)>=3?COUNTRIES:(data.internationalVersion||0)>=2?LEGACY_COUNTRIES:oldOrder,index=previous.findIndex(c=>c.id===country.id);return index<0?0:Math.max(0,Math.floor(Number(data.countryAttempts?.[index])||0));})};
}
export function recordInternationalResult(save,mission,success){
 save.completedCountryIds=completedCountries(save);save.campaignCompleted=save.completedCountryIds.length;save.internationalVersion=3;save.countryAttempts??=Array(COUNTRIES.length).fill(0);save.countryAttempts[mission.country.index]=(save.countryAttempts[mission.country.index]||0)+1;
 if(success&&mission.playMode==='story'){
 if(!save.completedCountryIds.includes(mission.country.id))save.completedCountryIds.push(mission.country.id);
 save.campaignCompleted=save.completedCountryIds.length;save.countryId=mission.country.id;save.storyReplayId=null;
 const next=COUNTRIES[mission.country.index+1];save.pendingTravel=storyCountries(save).includes(next)?{from:mission.country.id,to:next.id}:null;
 }
}
export function lateContactRound(level,attempt){if(level<5)return null;const slot=Math.max(0,attempt)%10;return [0,2,4,7,9].includes(slot);}

// Derive a departure from the completed result, never the mutable menu selection.
export function nextFlight(result,save){
 if(!result?.success||result.playMode!=='story')return null;
 const from=COUNTRIES.find(c=>c.id===result.countryId),to=from&&COUNTRIES[from.index+1];
 return from&&storyCountries(save).includes(to)&&completedCountries(save).includes(from.id)?{from,to}:null;
}

export function pendingFlight(save){
 if(save.storyReplayId||save.playMode!=='story'||!save.pendingTravel)return null;
 const from=COUNTRIES.find(c=>c.id===save.pendingTravel.from),to=from&&COUNTRIES[from.index+1];
 return from&&storyCountries(save).includes(to)&&completedCountries(save).includes(from.id)?{from,to}:null;
}
