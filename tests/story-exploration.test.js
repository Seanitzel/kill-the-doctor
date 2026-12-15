import test from 'node:test';
import assert from 'node:assert/strict';
import {COUNTRIES,storyCountries,setPlayMode,countryFor,migrateInternational,pendingFlight,unlockedCountries,campaignProgress,recordInternationalResult} from '../src/game/international.js';
import {readSave} from '../src/game/mission.js';

test('only the next and previously completed Story hospitals can be selected',()=>{
 const save={internationalVersion:3,playMode:'story',completedCountryIds:[],campaignCompleted:0};
 for(const country of COUNTRIES){
  const unlocked=COUNTRIES.slice(0,country.index+1);
  assert.deepEqual(storyCountries(save),unlocked);
  assert.deepEqual(unlockedCountries(save),unlocked.slice(0,-1));
  for(const locked of COUNTRIES.slice(country.index+1)){
   const before=structuredClone(save);
   assert.equal(setPlayMode(save,'story',locked.id),false);
   assert.deepEqual(save,before);
   assert.equal(migrateInternational({...save,storyReplayId:locked.id}).storyReplayId,null);
  }
  assert.ok(setPlayMode(save,'story',country.id));
  const restored=migrateInternational(save);
  assert.equal(countryFor(restored).id,country.id);
  const mission={country,playMode:'story'};
  recordInternationalResult(save,mission,false);
  assert.equal(campaignProgress(save),country.index);
  assert.equal(setPlayMode(save,'freestyle',country.id),false);
  recordInternationalResult(save,mission,true);
  assert.equal(campaignProgress(save),country.index+1);
  const flight=pendingFlight(save);
  assert.equal(flight?.to,COUNTRIES[country.index+1]);
 }
 assert.deepEqual(storyCountries(save),COUNTRIES);
 assert.ok(setPlayMode(save,'freestyle','france'));
 assert.equal(countryFor(save).id,'france');
});

test('creator Story selection restores independently of campaign or Freeplay unlocks',()=>{
 const save={internationalVersion:3,playMode:'story',completedCountryIds:['france'],campaignCompleted:1};
 assert.deepEqual(storyCountries(save,true),COUNTRIES);
 assert.equal(setPlayMode(save,'story','england',true),true);
 assert.deepEqual(save.completedCountryIds,['france']);
 assert.equal(campaignProgress(save),1);
 assert.equal(setPlayMode(save,'freestyle','england',true),false);
 const storage={getItem:()=>JSON.stringify(save)};
 assert.equal(countryFor(readSave(storage,{exploreStory:true})).id,'england');
 assert.equal(countryFor(readSave(storage)).id,'nigeria');
});
