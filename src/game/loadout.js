export const CHARACTERS = [
  {id:'male',name:'Adrian',gender:'male',accent:'#485766',hair:'#342b28',skin:'#d4ad8d',cost:0,description:'A composed, tailored silhouette'},
  {id:'female',name:'Alex',gender:'female',accent:'#596c77',hair:'#302329',skin:'#d4ad8d',cost:0,description:'A polished, confident presence'},
  {id:'custom',name:'Your character',gender:'male',accent:'#3f657b',hair:'#211d22',skin:'#805a45',cost:0,description:'Create an identity of your own'},
];
const LEGACY_PROFILES={
  noah:{name:'Noah',gender:'male',accent:'#5c756d',hair:'#292421',skin:'#bb8664'},
  samira:{name:'Samira',gender:'female',accent:'#76627e',hair:'#211d22',skin:'#a97758'},
  river:{name:'River',gender:'male',accent:'#806549',hair:'#afaba4',skin:'#d4ad8d'},
  iman:{name:'Iman',gender:'female',accent:'#3f657b',hair:'#2c2628',skin:'#805a45'},
};
export const OUTFIT_COLORS=['#485766','#3f657b','#5c756d','#76627e','#806549','#803e49','#20252d','#e6dcd0'];
export const HAIR_COLORS=['#171619','#514339','#8b6541','#afaba4','#d0aa6f','#df789d','#a84e7d'];
export const HIGHLIGHT_COLORS=['#d0aa6f','#ece3d2','#df789d','#b389d2'];
export const SKIN_COLORS=['#f3ddca','#d4ad8d','#bb8664','#a97758','#805a45','#5c3c2d','#3e281f','#271c18'];
export const EYE_COLORS=['#566d89','#537b60','#79533a','#a4a5a0','#7a6042'];
export const PREMIUM_OUTFITS=[
 {id:'shearling',gender:'male',name:'Shearling aviator · scarf & beanie',cost:115,base:'jacket',color:'#664630',pants:'#25303d',trim:'#d6c4a2',shoes:'#563c2c'},
 {id:'midnight-chain',gender:'male',name:'Midnight turtleneck · silver chain',cost:125,base:'turtleneck',color:'#161b26',pants:'#242733',trim:'#acb4bb',shoes:'#11151c'},
 {id:'biker',gender:'male',name:'Black leather biker · aviators',cost:140,base:'jacket',color:'#14171b',pants:'#191c22',trim:'#a9b2ba',shoes:'#11151a'},
 {id:'black-tie',gender:'male',name:'Black suit · tie & sunglasses',cost:100,base:'suit',color:'#1a1d23',pants:'#1a1d23',trim:'#e6e5e1',shoes:'#101318'},
 {id:'camel-coat',gender:'male',name:'Camel overcoat · cuffed jeans',cost:150,base:'coat',color:'#a47b57',pants:'#819eae',trim:'#24272d',shoes:'#161b22'},
 {id:'navy-pantsuit',gender:'female',name:'Navy pantsuit · white blouse',cost:115,base:'suit',color:'#2c3448',pants:'#2c3448',trim:'#ececea',shoes:'#12151c'},
 {id:'black-skirt-suit',gender:'female',name:'Black skirt suit · gloves & heels',cost:125,base:'suit',color:'#171a22',pants:'#20212a',trim:'#272b35',shoes:'#11131b'},
 {id:'white-jumpsuit',gender:'female',name:'White jumpsuit · tall lace-up boots',cost:150,base:'jumpsuit',color:'#eceeed',pants:'#eceeed',trim:'#171a20',shoes:'#101318'},
 {id:'brown-coat-skirt',gender:'female',name:'Brown overcoat · denim skirt & sunglasses',cost:150,base:'coat-skirt',color:'#514038',pants:'#354555',trim:'#11151b',shoes:'#191c22'},
 {id:'latex',gender:'female',name:'Gloss black latex · signature boots',cost:140,base:'jumpsuit',color:'#101217',pants:'#101217',trim:'#929a9e',shoes:'#10141a'}
];
export const premiumOutfitsFor=gender=>PREMIUM_OUTFITS.filter(o=>o.gender===gender);
export const outfitsFor=gender=>OUTFITS.filter(o=>!o.gender||o.gender===gender);
export const FACE_SHAPES={eyeShape:[{id:'natural',name:'Natural'},{id:'almond',name:'Almond'},{id:'round',name:'Round'},{id:'lifted',name:'Lifted'}],noseShape:[{id:'natural',name:'Natural'},{id:'slender',name:'Slender'},{id:'broad',name:'Broad'},{id:'defined',name:'Defined bridge'}],mouthShape:[{id:'natural',name:'Natural'},{id:'full',name:'Full'},{id:'soft',name:'Soft bow'},{id:'wide',name:'Wide'}]};
const LEGACY_OUTFITS={nocturne:['black-tie','navy-pantsuit'],ivory:['shearling','white-jumpsuit'],velvet:['camel-coat','black-skirt-suit'],cobalt:['biker','latex'],expedition:['midnight-chain']};
export function normalizeWardrobe(value){const ids=(Array.isArray(value)?value:[]).flatMap(id=>LEGACY_OUTFITS[id]||[id]);return PREMIUM_OUTFITS.filter(o=>ids.includes(o.id)).map(o=>o.id);}
export function ownsOutfit(save,id){return !PREMIUM_OUTFITS.some(o=>o.id===id)||normalizeWardrobe(save.ownedOutfits).includes(id);}
export function purchaseOutfit(save,id){const item=PREMIUM_OUTFITS.find(o=>o.id===id);if(!item||ownsOutfit(save,id)||save.coins<item.cost)return false;save.coins-=item.cost;save.ownedOutfits=[...normalizeWardrobe(save.ownedOutfits),id];return true;}
export const OUTFITS=[{id:'casual',name:'Casual shirt'},{id:'jacket',name:'Field jacket'},{id:'tactical',name:'Tactical vest'},{id:'suit',name:'Tailored suit'},...PREMIUM_OUTFITS];
export const HAIRSTYLE_CHOICES=[{id:'original',name:'Signature cut'},{id:'cropped',name:'Cropped'},{id:'slick',name:'Slicked back'},{id:'ponytail',name:'Back ponytail'},{id:'ponytail-front',name:'Side-part ponytail'},{id:'ponytail-side',name:'Side ponytail'},{id:'afro',name:'Natural afro'},{id:'braids',name:'Long braids'},{id:'straight',name:'Long straight'},{id:'curls-short',name:'Short curls'},{id:'curls-long',name:'Long curls'}];
export const TATTOO_CHOICES=[{id:'none',name:'No tattoos'},{id:'botanical',name:'Botanical ink'},{id:'geometric',name:'Geometric ink'}];
const validHex=value=>typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value);
export function defaultAppearance(c=CHARACTERS[0]){return {eyeShape:'natural',mouthShape:'natural',noseShape:'natural',name:'',gender:c.gender||'male',accent:c.accent,pants:'#455b70',shoes:'#4a5b66',hair:c.hair,skin:c.skin,eyes:EYE_COLORS[0],outfit:c.id==='male'?'suit':'casual',hairstyle:c.id==='female'?'slick':'original',highlights:'none',tattoos:'none',glasses:false,sunglasses:false,cap:false,watch:false,purse:false,necklace:false,earrings:false,jewelry:false};}
export function normalizeAppearance(value={},base=CHARACTERS[0]){
  value=value&&typeof value==='object'?value:{};const result=defaultAppearance(base);if(typeof value.name==='string')result.name=value.name.slice(0,24);
  if(['male','female'].includes(value.gender))result.gender=value.gender;
  for(const key of ['accent','pants','shoes','hair','skin','eyes'])if(validHex(value[key]))result[key]=value[key];
  if(value.highlights==='none'||validHex(value.highlights))result.highlights=value.highlights;
  for(const [key,options] of [['outfit',OUTFITS],['hairstyle',HAIRSTYLE_CHOICES],['tattoos',TATTOO_CHOICES]])if(options.some(option=>option.id===value[key]))result[key]=value[key];
  for(const key of ['glasses','sunglasses','cap','watch','purse','necklace','earrings','jewelry'])result[key]=value[key]===true;
  for(const [key,choices] of Object.entries(FACE_SHAPES))if(choices.some(o=>o.id===value[key]))result[key]=value[key];
  if(value.necklace===undefined&&value.jewelry)result.necklace=true;if(value.earrings===undefined&&value.jewelry)result.earrings=true;result.jewelry=result.necklace||result.earrings;
  if(LEGACY_OUTFITS[value.outfit])result.outfit=LEGACY_OUTFITS[value.outfit].find(id=>PREMIUM_OUTFITS.find(o=>o.id===id)?.gender===result.gender)||'casual';
  if(PREMIUM_OUTFITS.some(o=>o.id===result.outfit&&o.gender!==result.gender))result.outfit='casual';
  if(result.sunglasses)result.glasses=false;
  return result;
}
export function migrateCharacterSave(data){
  const legacy=LEGACY_PROFILES[data.character],id=legacy?'custom':CHARACTERS.some(c=>c.id===data.character)?data.character:'male';
  const base=legacy||CHARACTERS.find(c=>c.id===id),appearance=normalizeAppearance(data.appearance,base);
  if(legacy){appearance.gender=legacy.gender;if(!appearance.name.trim())appearance.name=legacy.name;}
  const customAppearance=normalizeAppearance(data.customAppearance|| (id==='custom'?appearance:{}),CHARACTERS[2]);
  return {character:id,unlockedCharacters:CHARACTERS.map(c=>c.id),appearance,customAppearance,customSlots:normalizeCustomSlots(data.customSlots),characterLooks:Object.fromEntries(CHARACTERS.filter(c=>c.id!=='custom').map(c=>[c.id,normalizeAppearance(data.characterLooks?.[c.id]||(id===c.id?appearance:{}),c)])),colorDefaults:Object.fromEntries(['accent','pants','shoes','hair','skin','eyes','highlights'].filter(k=>validHex(data.colorDefaults?.[k])).map(k=>[k,data.colorDefaults[k]]))};
}
export function normalizeCustomSlots(value){return Array.from({length:3},(_,i)=>value?.[i]&&typeof value[i]==='object'?normalizeAppearance(value[i],CHARACTERS[2]):null);}
export function saveCustomSlot(save,index){if(!Number.isInteger(index)||index<0||index>2)return false;save.customSlots=normalizeCustomSlots(save.customSlots);save.customSlots[index]=normalizeAppearance(profileFor(save),CHARACTERS[2]);return true;}
export function loadCustomSlot(save,index){if(!Number.isInteger(index)||index<0||index>2||!save.customSlots?.[index])return false;save.character='custom';save.appearance=normalizeAppearance(save.customSlots[index],CHARACTERS[2]);save.customAppearance={...save.appearance};return true;}
export function clearCustomSlot(save,index){if(!Number.isInteger(index)||index<0||index>2)return false;save.customSlots=normalizeCustomSlots(save.customSlots);save.customSlots[index]=null;return true;}
export function selectHairstyle(save){save.appearance.cap=false;}
export const exampleCharacterName=gender=>gender==='female'?'Sarah':'Mike';
export function profileFor(save){const base=CHARACTERS.find(c=>c.id===save.character)||CHARACTERS[0],appearance=normalizeAppearance(save.appearance,base);if(!ownsOutfit(save,appearance.outfit))appearance.outfit='casual';if(base.id!=='custom')for(const key of Object.keys(FACE_SHAPES))appearance[key]='natural';return {...base,...appearance,gender:base.id==='custom'?appearance.gender:base.gender,name:appearance.name.trim()||base.name,refined:true};}
export function rememberCharacter(save){if(save.character==='custom')save.customAppearance=normalizeAppearance(save.appearance,CHARACTERS[2]);else{save.characterLooks||={};save.characterLooks[save.character]=normalizeAppearance(save.appearance,CHARACTERS.find(c=>c.id===save.character));}}
export function lookFor(save,id){const c=CHARACTERS.find(c=>c.id===id)||CHARACTERS[0];return save.character===id?save.appearance:id==='custom'?save.customAppearance:save.characterLooks?.[id]||{...defaultAppearance(c),...save.colorDefaults};}
export function selectCharacter(save,id){const c=CHARACTERS.find(c=>c.id===id);if(!c)return false;rememberCharacter(save);const next=lookFor({...save,character:null},id);save.character=id;save.appearance=normalizeAppearance(next,c);save.unlockedCharacters=CHARACTERS.map(c=>c.id);return true;}
export function unlockCharacter(save,id){return CHARACTERS.some(c=>c.id===id)&&!save.unlockedCharacters?.includes(id)?selectCharacter(save,id):false;}
export function weaponInfo(save,kind=save.loadout?.weapon||'pistol'){
  const sniper=kind==='sniper'&&save.upgrades?.sniper>0,mag=save.upgrades?.magazine||0;
  return sniper?{id:'sniper',name:'SCOPED RIFLE',capacity:4+mag,reserve:16,range:80,cooldown:1.05/(1+(save.upgrades?.power||0)*.12),reload:2.2/(1+(save.upgrades?.reload||0)*.18),assist:1+(save.upgrades?.accuracy||0)*.12,damage:1+(save.upgrades?.power||0)*.5,fov:19}:{id:'pistol',name:'SERVICE PISTOL',capacity:6+mag*2,reserve:30,range:28,cooldown:.32/(1+(save.upgrades?.power||0)*.12),reload:1.4/(1+(save.upgrades?.reload||0)*.18),assist:1+(save.upgrades?.accuracy||0)*.12,damage:1+(save.upgrades?.power||0)*.5,fov:48};
}
export function maskProtects(save){return !!(save.loadout?.mask&&((save.loadout.maskType||'n95')==='n95')&&(save.upgrades?.n95||save.upgrades?.mask));}
export function gasBlocked(save,random=Math.random){return maskProtects(save)||!!(save.loadout?.mask&&save.loadout.maskType==='regular'&&save.upgrades?.regularMask&&random()<.7);}
export function hasMask(save){return !!(save.upgrades?.mask||save.upgrades?.n95||save.upgrades?.regularMask);}
export const STAFF_BONUS=25;
export function mayHitStaff(mission,npc){return npc.id==='target'||mission.type==='standard'&&!!npc.wasHidden||!!(mission.policeAlert&&['security','police'].includes(npc.role))||!!(mission.targetDown&&(npc.complicity||npc.operationDoctor||['security','police'].includes(npc.role)));}
export function seesDrawnWeapon(observer,player,yaw,visible,range=11){
  if(!visible)return false;const dx=player.x-observer.x,dz=player.z-observer.z,d=Math.hypot(dx,dz);
  return d<range&&(d<2.5||(dx*Math.sin(yaw)+dz*Math.cos(yaw))/Math.max(d,.001)>.1);
}
