import {test,expect,devices} from '@playwright/test';
const {defaultBrowserType,...phone}=devices['iPhone 12 Pro Max landscape'];test.use({...phone,browserName:'webkit',launchOptions:{}});
async function boot(page,country){await page.addInitScript(country=>localStorage.setItem('ktd-northline-v1',JSON.stringify({internationalVersion:3,playMode:'story',storyReplayId:country,guidanceMilestones:{story:true},settings:{quality:'high',volume:0,speech:false}})),country);await page.goto('/');await page.getByRole('button',{name:'ENTER THE HOSPITAL',exact:false}).tap();await page.getByRole('button',{name:'Skip story',exact:true}).tap();await page.waitForFunction(()=>window.__ktd?.engine.mission&&!window.__ktd.engine.paused);}
test('iPhone Romania loads beige marble with faint square joints and releases artwork across country changes',async({page},testInfo)=>{
 test.setTimeout(180000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await boot(page,'romania');
 const finish=await page.evaluate(()=>{
  const material=window.__ktd.engine.materials.floor, floor=material.map.image;
  const {data}=floor.getContext('2d').getImageData(0,0,512,512);
  let beige=0;
  for(let i=0;i<data.length;i+=4){
   const red=data[i],green=data[i+1],blue=data[i+2];
   if(red>=198&&red<=240&&red-green>=36&&red-green<=50&&green-blue>=33&&green-blue<=41)beige++;
  }
  const green=(x,y)=>data[(y*512+x)*4+1];
  const joints=[128,256,384].flatMap(edge=>[
   offset=>green(edge-3,offset)-green(edge-1,offset),
   offset=>green(offset,edge-3)-green(offset,edge-1),
  ]).map(contrast=>{
   let sum=0;
   for(let i=4;i<508;i++)sum+=contrast(i);
   return sum/504;
  });
  return {beigeRatio:beige/(512*512),joints,albedo:material.color.toArray(),roughness:material.roughness};
 });
 expect(finish.albedo).toEqual([.52,.52,.52]);
 expect(finish.roughness).toBe(.32);
 expect(finish.beigeRatio).toBeGreaterThan(.98);
 for(const joint of finish.joints){
  expect(joint).toBeGreaterThan(3);
  expect(joint).toBeLessThan(18);
 }
 await page.evaluate(()=>{const e=window.__ktd.engine;e.renderer.setAnimationLoop(null);e.playerPos.set(0,0,27);e.player.root.position.copy(e.playerPos);e.yaw=Math.PI;e.pitch=.1;e.updateCamera(.1,true);e.updateLights();e.renderScene();});await page.screenshot({path:'artifacts/revision327/egypt-iphone.png'});
 const result=await page.evaluate(async()=>{const e=window.__ktd.engine,{Mission}=await import('/src/game/mission.js');const maxes=[],released=[];for(const country of ['nigeria','romania','nigeria','romania']){const previous=Object.values(e.materials).map(m=>m.map?.image).filter(i=>i&&typeof i.close==='function');const save={...e.mission.save,storyReplayId:country,activeAssignment:null};await e.start(new Mission(save,123));e.renderer.setAnimationLoop(null);e.renderScene();released.push(previous.every(i=>i.width===0));const sizes=Object.values(e.materials).filter(m=>m.map?.image).map(m=>Math.max(m.map.image.width,m.map.image.height));maxes.push({country,max:Math.max(...sizes),resources:{...e.renderer.info.memory},vases:e.hospitals[0].group.userData.flowerVases});}return{maxes,released,failed:e.runtimeFailed,lost:!!e.contextLost};});
 expect(result.failed||result.lost).toBe(false);expect(result.released.every(Boolean)).toBe(true);expect(result.maxes.every(v=>v.max<=512)).toBe(true);const egypt=result.maxes.filter(v=>v.country==='romania');expect(egypt[1].resources.textures).toBeLessThanOrEqual(egypt[0].resources.textures+10);expect(egypt[1].vases.some(p=>p.triage)).toBe(true);await testInfo.attach('artwork-ownership',{body:JSON.stringify(result,null,2),contentType:'application/json'});expect(errors).toEqual([]);
});
