import {test,expect,devices} from '@playwright/test';
const {defaultBrowserType,...phone}=devices['iPhone 12 Pro Max landscape'];test.use({...phone,browserName:'webkit',launchOptions:{}});
async function boot(page,country){await page.addInitScript(country=>localStorage.setItem('ktd-northline-v1',JSON.stringify({internationalVersion:3,playMode:'story',storyReplayId:country,guidanceMilestones:{story:true},settings:{quality:'high',volume:0,speech:false}})),country);await page.goto('/');await page.getByRole('button',{name:'ENTER THE HOSPITAL',exact:false}).tap();await page.getByRole('button',{name:'Skip story',exact:true}).tap();await page.waitForFunction(()=>window.__ktd?.engine.mission&&!window.__ktd.engine.paused);}
test('iPhone Romania loads floral walls and white/gold marble, keeps the triage vase clear and releases artwork across country changes',async({page},testInfo)=>{
 test.setTimeout(180000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await boot(page,'romania');
 const finish=await page.evaluate(async()=>{
  const floor=window.__ktd.engine.materials.floor.map.image;
  const source=await fetch('/images/interiors/egypt-marble.jpg').then(response=>response.blob());
  const bitmap=await createImageBitmap(source,{imageOrientation:'flipY'});
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(bitmap,0,0);
  bitmap.close();
  const original=ctx.getImageData(0,0,512,512).data;
  const recolored=floor.getContext('2d').getImageData(0,0,512,512).data;
  let stone=0,veins=0;
  for(let y=2;y<512;y++)for(let x=2;x<512;x++){
   if(x%128<2||x%128>126||y%128<2||y%128>126)continue;
   const i=(y*512+x)*4;
   if(original[i]<25&&Math.abs(original[i]-original[i+2])<5&&recolored[i+2]>230)stone++;
   if(original[i]-original[i+2]>110&&recolored[i]-recolored[i+2]>85)veins++;
  }
  return {stone,veins};
 });
 expect(finish.stone).toBeGreaterThan(50000);
 expect(finish.veins).toBeGreaterThan(2500);
 await page.evaluate(()=>{const e=window.__ktd.engine;e.renderer.setAnimationLoop(null);e.playerPos.set(0,0,27);e.player.root.position.copy(e.playerPos);e.yaw=Math.PI;e.pitch=.1;e.updateCamera(.1,true);e.updateLights();e.renderScene();});await page.screenshot({path:'artifacts/revision327/egypt-iphone.png'});
 const result=await page.evaluate(async()=>{const e=window.__ktd.engine,{Mission}=await import('/src/game/mission.js');const maxes=[],released=[];for(const country of ['nigeria','romania','nigeria','romania']){const previous=Object.values(e.materials).map(m=>m.map?.image).filter(i=>i&&typeof i.close==='function');const save={...e.mission.save,storyReplayId:country,activeAssignment:null};await e.start(new Mission(save,123));e.renderer.setAnimationLoop(null);e.renderScene();released.push(previous.every(i=>i.width===0));const sizes=Object.values(e.materials).filter(m=>m.map?.image).map(m=>Math.max(m.map.image.width,m.map.image.height));maxes.push({country,max:Math.max(...sizes),resources:{...e.renderer.info.memory},vases:e.hospitals[0].group.userData.flowerVases});}return{maxes,released,failed:e.runtimeFailed,lost:!!e.contextLost};});
 expect(result.failed||result.lost).toBe(false);expect(result.released.every(Boolean)).toBe(true);expect(result.maxes.every(v=>v.max<=512)).toBe(true);const egypt=result.maxes.filter(v=>v.country==='romania');expect(egypt[1].resources.textures).toBeLessThanOrEqual(egypt[0].resources.textures+10);expect(egypt[1].vases.some(p=>p.triage)).toBe(true);await testInfo.attach('artwork-ownership',{body:JSON.stringify(result,null,2),contentType:'application/json'});expect(errors).toEqual([]);
});
