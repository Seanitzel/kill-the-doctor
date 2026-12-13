import fs from 'node:fs';
import {test,expect,devices} from '@playwright/test';
const phone=!!process.env.KTD_VISUAL_PHONE,tablet=!!process.env.KTD_VISUAL_TABLET,layout=tablet?'ipad':phone?'phone':'desktop';if(phone){const {defaultBrowserType,...device}=devices[tablet?'iPad Pro 11 landscape':'iPhone 12 Pro Max landscape'];test.use({...device,browserName:'webkit',launchOptions:{}});}
async function boot(page,country='china',extra={}){await page.goto('/favicon.svg');await page.evaluate(({country,extra})=>localStorage.setItem('ktd-northline-v1',JSON.stringify({coins:50000,internationalVersion:3,playMode:'story',storyReplayId:country,guidancePolicy:2,settings:{quality:'high',volume:0,speech:false},...extra})),{country,extra});await page.goto('/');await page.getByRole('button',{name:'ENTER THE HOSPITAL',exact:false}).click();await page.getByRole('button',{name:'Skip story',exact:true}).click();await page.waitForFunction(()=>window.__ktd?.engine.mission&&!window.__ktd.engine.paused);await page.evaluate(()=>window.__ktd.engine.renderer.setAnimationLoop(null));}

test('both new female premium renders and actual five-item wardrobe',async({page})=>{test.setTimeout(120000);await page.goto('/favicon.svg');await page.evaluate(()=>localStorage.setItem('ktd-northline-v1',JSON.stringify({coins:50000,settings:{volume:0,speech:false}})));await page.goto('/');await page.getByRole('button',{name:'Character studio',exact:true}).click();await page.waitForFunction(()=>!!window.__ktd?.engine.assets);await page.getByRole('button',{name:'Select Alex',exact:true}).click();await page.getByRole('button',{name:'Outfit',exact:true}).click();const rows=page.locator('.premium-wardrobe article');await expect(rows).toHaveCount(5);for(const label of ['Gloss black latex','Brown overcoat']){const row=rows.filter({hasText:label});await row.getByRole('button',{name:'Preview',exact:false}).click();await page.locator('.live-character-preview canvas').evaluate(e=>{e.style.width='450px';e.style.height='450px';e.style.maxHeight='none';e.parentElement.style.width='450px';});await page.locator('.live-character-preview canvas').scrollIntoViewIfNeeded();await page.waitForTimeout(180);await page.locator('.live-character-preview canvas').screenshot({path:`artifacts/revision339/${label.startsWith('Gloss')?'latex':'coat'}-${layout}.png`});}});

test('equipping the mask facing away and stirring for 30 seconds keeps it on both faces',async({page},info)=>{test.setTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await boot(page,'china',{character:'female',upgrades:{n95:1},loadout:{mask:true,maskType:'n95'}});const report=await page.evaluate(async()=>{const e=window.__ktd.engine,{findCoffeeStance}=await import('/src/game/coffee-approach.js'),{mixingYaw}=await import('/src/game/office-mixing.js');const o=e.objectives.china;e.setFloor(o.officeFloor);o.phase='bathroom';o.doctor.pos.set(o.bathroomGoal.x,0,o.bathroomGoal.z);o.returnAt=9999;o.case.glassPrivacy=true;o.glassPrivacy.set(true);let stance;for(let j=0;j<32&&!stance;j++){const a=j*Math.PI/16,x=o.cupPoint.x+Math.sin(a)*.44,z=o.cupPoint.z+Math.cos(a)*.44;if(!e.canStand(x,z,.3,e.floor))continue;e.playerPos.set(x,0,z);e.player.root.position.copy(e.playerPos);stance=findCoffeeStance(e,o.mixing,o.cupPoint,p=>o.roomOf(p)===o.office.id);}if(!stance)return{stance:false};e.playerPos.set(stance.x,0,stance.z);e.player.root.position.copy(e.playerPos);e.player.root.rotation.y=mixingYaw(e.playerPos,o.cupPoint);e.yaw=e.player.root.rotation.y;e.refreshLoadout();const cup=e.player.root.getObjectByName('Folded respirator face cup'),T=await import('/node_modules/.vite/deps/three.js');let anchor=cup;while(anchor.parent&&anchor.parent!==e.player.head)anchor=anchor.parent;const before=e.player.head.worldToLocal(cup.getWorldPosition(new T.Vector3())).clone();let maxError=0,visible=0;for(let i=0;i<900;i++){e.time+=1/30;e.player.animate(e.time,0,1/30);e.playerGear.update(e.mission.save);o.mixing.update(true);e.player.root.updateMatrixWorld(true);maxError=Math.max(maxError,e.player.head.worldToLocal(cup.getWorldPosition(new T.Vector3())).distanceTo(before));visible+=Number(o.mixing.root.visible);}e.playerGear.update(e.mission.save);e.updateLights();e.updateCamera(.1,true);const head=e.player.head.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,.10,0)),front=new T.Vector3(0,0,1).applyQuaternion(e.player.root.getWorldQuaternion(new T.Quaternion()));e.camera.position.copy(head).addScaledVector(front,.85).add(new T.Vector3(.25,.07,0));e.camera.lookAt(head);e.renderScene();return{stance:true,anchored:anchor.parent===e.player.head,maxError,visible,front:before.z};});expect(report.stance).toBe(true);expect(report.anchored).toBe(true);expect(report.maxError).toBeLessThan(1e-5);expect(report.visible).toBe(900);expect(report.front).toBeGreaterThan(0);expect(errors).toEqual([]);await page.screenshot({path:`artifacts/revision339/mask-mixing-${layout}.png`});await info.attach('full-mixing-mask',{body:JSON.stringify(report),contentType:'application/json'});});

test('Run survives the actual lift picker and arrival and the journal logs Room 301',async({page})=>{await boot(page);await page.evaluate(()=>{const e=window.__ktd.engine;e.setFloor(2);e.emitHUD();e.touchInput.sprint=true;e.hooks.lift();});await page.getByRole('button',{name:/Ground floor/}).click();await page.waitForFunction(()=>window.__ktd.engine.floor===0&&!window.__ktd.engine.paused);expect(await page.evaluate(()=>window.__ktd.engine.touchInput.sprint)).toBe(true);if(phone){const run=page.locator('.phone-controls button').filter({hasText:/^RUN$/});await expect(run).toHaveClass(/active/);await run.click();expect(await page.evaluate(()=>window.__ktd.engine.touchInput.sprint)).toBe(false);}await page.evaluate(()=>{const e=window.__ktd.engine;e.nearestInteractable=()=>({type:'directory'});e.interact();});await page.getByRole('button',{name:'RECORD & CONTINUE',exact:true}).click();await page.evaluate(()=>window.__ktd.engine.hooks.journal());await expect(page.getByRole('heading',{name:'KTD Evidence Journal',exact:true})).toBeVisible();await expect(page.locator('.journal')).toContainText('301');expect(await page.locator('.mask-status').count()).toBe(0);});

test('stairwell access doors control both trips while only the current full floor renders',async({page},info)=>{
  await boot(page,'america');
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('framenavigated',frame=>{if(frame===page.mainFrame())errors.push('Assignment page navigated');});
  const report=await page.evaluate(async()=>{
    const e=window.__ktd.engine;
    const mission=e.mission;
    const {beginStairs,advanceStairs,syncStairFloors}=await import('/src/game/stairs.js');
    const place=(x,z,yaw)=>{
      e.playerPos.set(x,0,z);e.player.root.position.copy(e.playerPos);e.yaw=yaw;syncStairFloors(e);
    };
    const move=(dx,dz,steps=16)=>{for(let i=0;i<steps;i++)e.move(dx/steps,dz/steps);};
    const swing=(door,floor)=>{for(let i=0;i<25;i++)e.updateDoor(door,.08,floor);};
    e.setFloor(0);
    const ground=e.levels[0].stairDoor,upper=e.levels[1].stairDoor;
    const groundHospital=e.hospitals[0],upperHospital=e.hospitals[1];
    const groundSign=groundHospital.group.getObjectByName('Lift floor indicator').material.map;
    const drawGroundSign=()=>{
      const lift=groundHospital.lift;
      place(lift.x,lift.faceZ+2.5,Math.PI);
      e.updateCamera(.1,true);e.renderScene();
      return e.renderer.properties.has(groundSign);
    };
    const firstUpload=drawGroundSign();
    place(ground.x,ground.z+1.25,Math.PI);
    const up=e.levels[0].stairLinks.find(s=>s.destination===1);
    const outsideCannotUseStairs=!beginStairs(e,up);
    const entrancePrompt=e.nearestInteractable()?.door===ground;
    move(0,-1.95);
    const closedBlocks=e.playerPos.z>ground.z;
    e.interact();swing(ground,0);move(0,-1.22);
    const openPasses=e.playerPos.z<ground.z;
    place(up.x,up.z,Math.PI);
    const before=!upperHospital.group.visible&&upperHospital.stairwell.parent===e.scene&&upperHospital.stairwell.position.y===3.6;
    const started=beginStairs(e,up);
    const samples=[],images=[];
    let biggest=0,previous=e.playerPos.clone();
    for(let i=0;i<240&&e.stairTravel;i++){
      e.time+=.05;advanceStairs(e,.05);
      if(e.stairTravel){biggest=Math.max(biggest,e.playerPos.distanceTo(previous));previous.copy(e.playerPos);}
      e.updateCamera(.05);
      if([40,140].includes(i)){e.renderScene();images.push({frame:i,png:e.renderer.domElement.toDataURL('image/png')});}
      if([10,80,150].includes(i))samples.push(upperHospital.stairwell.parent===e.scene&&!upperHospital.group.visible);
    }
    const arrived=e.floor===1&&e.playerPos.y===0&&!groundHospital.group.visible;
    const facesExit=e.yaw===0&&e.playerPos.x===upper.x&&e.nearestInteractable()?.door===upper;
    // The first landing frame stays responsive by retiring the old floor in
    // small batches after the new floor is visible.
    e.time += .5;
    for(let i=0;e.floorRelease&&i<120;i++)e.releaseStairGraphics();
    const floorTextureResidency=e.renderer.properties.has(groundSign)===!e.mobile;
    move(0,1.95);
    const exitBlocks=e.playerPos.z<upper.z;
    const exitPrompt=e.nearestInteractable()?.door===upper;
    e.interact();swing(upper,1);move(0,1.95);
    const exitPasses=e.playerPos.z>upper.z;
    const down=e.levels[1].stairLinks.find(s=>s.destination===0);
    place(down.x,down.z,Math.PI);
    const downStarted=beginStairs(e,down);
    for(let i=0;i<240&&e.stairTravel;i++){e.time+=.05;advanceStairs(e,.05);}
    e.updateLights();e.updateCamera(.1,true);e.renderScene();
    const back=e.floor===0&&e.mission===mission&&!e.runtimeFailed&&!e.contextLost;
    const returnUpload=drawGroundSign();
    return{outsideCannotUseStairs,entrancePrompt,closedBlocks,openPasses,before,started,arrived,facesExit,exitBlocks,exitPrompt,exitPasses,downStarted,back,firstUpload,floorTextureResidency,returnUpload,biggest,samples,images};
  });
  fs.mkdirSync('artifacts/revision339',{recursive:true});
  for(const capture of report.images)fs.writeFileSync(`artifacts/revision339/stair-step-${layout}-${capture.frame}.png`,Buffer.from(capture.png.split(',')[1],'base64'));
  delete report.images;
  await info.attach('stair-trips',{body:JSON.stringify(report),contentType:'application/json'});
  const {biggest,samples,...checks}=report;
  for(const [check,passed] of Object.entries(checks))expect(passed,check).toBe(true);
  expect(biggest).toBeLessThan(.2);
  expect(samples.every(Boolean)).toBe(true);
  expect(errors).toEqual([]);
  await page.screenshot({path:`artifacts/revision339/stairs-${layout}.png`});
});

test('a real WebGL reset preserves the same stair trip and the floor it arrives on',async({page})=>{
  await boot(page,'america');
  const initial=await page.evaluate(async()=>{
    const e=window.__ktd.engine;
    const {beginStairs,advanceStairs,syncStairFloors}=await import('/src/game/stairs.js');
    const gl=e.renderer.getContext(),ext=gl.getExtension('WEBGL_lose_context');
    if(!ext)return false;
    const link=e.levels[0].stairLinks.find(s=>s.destination===1);
    e.playerPos.set(link.x,0,link.z);e.player.root.position.copy(e.playerPos);syncStairFloors(e);
    beginStairs(e,link);
    for(let i=0;i<40;i++)advanceStairs(e,.05);
    const mission=e.mission,travel=e.stairTravel;
    window.ktdRestoreTest={ext,mission,travel,age:travel.age,advanceStairs};
    ext.loseContext();
    return true;
  });
  test.skip(!initial,'The browser does not provide the WebGL context-loss test extension');
  await expect(page.getByRole('status').filter({hasText:'Reconnecting graphics'})).toBeVisible();
  await page.evaluate(()=>window.ktdRestoreTest.ext.restoreContext());
  await expect(page.getByRole('status').filter({hasText:'Reconnecting graphics'})).toBeHidden({timeout:20000});
  const restored=await page.evaluate(()=>{
    const e=window.__ktd.engine,{mission,travel,age,advanceStairs}=window.ktdRestoreTest;
    const resumed=e.mission===mission&&e.stairTravel===travel&&e.stairTravel.age===age&&!e.runtimeFailed;
    for(let i=0;i<200&&e.stairTravel;i++)advanceStairs(e,.05);
    e.updateCamera(.1,true);e.renderScene();
    return{resumed,arrived:e.floor===1,drawCalls:e.renderer.info.render.calls};
  });
  expect(restored.resumed).toBe(true);
  expect(restored.arrived).toBe(true);
  expect(restored.drawCalls).toBeGreaterThan(0);
  await page.evaluate(()=>window.ktdRestoreTest.ext.loseContext());
  await expect(page.getByRole('status').filter({hasText:'Reconnecting graphics'})).toBeVisible();
  await page.evaluate(()=>window.ktdRestoreTest.ext.restoreContext());
  await expect(page.getByRole('status').filter({hasText:'Reconnecting graphics'})).toBeHidden({timeout:20000});
  const arrival=await page.evaluate(()=>{
    const e=window.__ktd.engine,door=e.levels[1].stairDoor;
    e.renderScene();
    return{sameMission:e.mission===window.ktdRestoreTest.mission,inPlace:e.floor===1&&e.nearestInteractable()?.door===door,drawCalls:e.renderer.info.render.calls};
  });
  expect(arrival.sameMission).toBe(true);
  expect(arrival.inPlace).toBe(true);
  expect(arrival.drawCalls).toBeGreaterThan(0);
});

test('basement security guard offers Talk and Snatch through the actual UI',async({page})=>{await boot(page,'india');await page.evaluate(()=>{const e=window.__ktd.engine,n=e.objectives.basementGuard;e.setFloor(0);e.playerPos.copy(n.pos);e.playerPos.z+=1;e.player.root.position.copy(e.playerPos);e.yaw=Math.PI;e.nearestInteractable=()=>({type:'npc',npc:n});e.interact();});await expect(page.getByRole('button',{name:'DISTRACT / TALK',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'SNATCH BASEMENT KEY',exact:true})).toBeVisible();await page.getByRole('button',{name:'DISTRACT / TALK',exact:true}).click();const report=await page.evaluate(()=>{const e=window.__ktd.engine,n=e.objectives.basementGuard;e.npcs=[n];e.crouched=true;e.interact();return{role:n.role,speed:n.speed,turn:n.visual.root.rotation.y};});await page.getByRole('button',{name:'SNATCH BASEMENT KEY',exact:true}).click();expect(await page.evaluate(()=>window.__ktd.engine.mission.keys.includes('basement'))).toBe(true);expect(report.role).toBe('security');expect(report.speed).toBeGreaterThan(2.5);});

test('regular female clothes use matte production maps and original boots',async({page})=>{await boot(page,'china',{character:'female',upgrades:{shoes:1}});const report=await page.evaluate(()=>{const e=window.__ktd.engine,clothes=[];e.player.model.traverse(o=>{if(o.isMesh&&/Outfit/.test(o.material?.name))clothes.push({name:o.name,roughness:o.material.roughness,map:!!o.material.roughnessMap,metal:!!o.material.metalnessMap});});return{clothes,sole:e.player.root.getObjectByName('Upgraded lightweight footwear Left').visible};});expect(report.clothes.length).toBeGreaterThan(0);expect(report.clothes.every(c=>c.roughness>=.85&&!c.map&&!c.metal)).toBe(true);expect(report.sole).toBe(false);});
