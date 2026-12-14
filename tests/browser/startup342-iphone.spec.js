import {devices,expect,test} from '@playwright/test';

const {defaultBrowserType,...iphone}=devices['iPhone 17 Pro Max landscape'];
test.use({...iphone,browserName:'webkit',launchOptions:{}});

async function goToMenu(page){
  await page.addInitScript(()=>{
    if(!localStorage.getItem('ktd-northline-v1')){
      localStorage.setItem('ktd-northline-v1',JSON.stringify({
        coins:850,internationalVersion:3,playMode:'story',storyReplayId:'america',
        settings:{quality:'high',volume:0,speech:false},
      }));
    }
  });
  await page.goto('/');
  return page.getByRole('button',{name:/ENTER THE HOSPITAL/});
}

async function enter(page,button){
  await button.click();
  const skip=page.getByRole('button',{name:'Skip story',exact:true});
  await expect(skip).toBeVisible();
  await skip.click();
}

async function verifyPlayable(page){
  await page.waitForFunction(()=>{
    const state=window.__northline;
    return state?.screen==='game'&&state.lastStart?.compatibility&&state.frame>10&&!state.paused;
  });
  await expect(page.getByRole('heading',{name:'Game loading'})).toBeHidden();
  await expect(page.locator('.viewport canvas')).toHaveCount(1);
  const state=await page.evaluate(()=>window.__northline);
  expect(state.lastStart.country).toBe('america');
  expect(state.coins).toBe(850);
  expect(state.settings.quality).toBe('high');
  const renderMode=await page.evaluate(()=>{
    const e=window.__ktd.engine;
    return {smoothing:!!e.smoothing,shadows:e.renderer.shadowMap.enabled,pixelRatio:e.renderer.getPixelRatio(),scale:e.renderBudget.scale};
  });
  expect(renderMode).toMatchObject({smoothing:false,shadows:false});
  expect(renderMode.scale).toBeGreaterThanOrEqual(.68);
  expect(renderMode.scale).toBeLessThanOrEqual(1);
  expect(renderMode.pixelRatio).toBeCloseTo(1.5*renderMode.scale,6);
}

test('loss of the real WebGL context at the first gameplay frame starts the same case on lighter graphics',async({page})=>{
  const errors=[],navigations=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations.push(frame.url());});
  const button=await goToMenu(page);
  const supported=await page.evaluate(()=>{
    const e=window.__ktd.engine;
    const extension=e.renderer.getContext().getExtension('WEBGL_lose_context');
    if(!extension)return false;
    const draw=e.renderScene.bind(e);
    e.renderScene=function(){
      if(this.starting&&this.mission&&!window.firstAttempt){
        window.firstAttempt={engine:this,seed:this.mission.seed,target:this.mission.target.name};
        extension.loseContext();
      }
      return draw();
    };
    return true;
  });
  test.skip(!supported,'WebGL context loss extension unavailable');
  await enter(page,button);
  await verifyPlayable(page);
  const preserved=await page.evaluate(()=>{
    const first=window.firstAttempt,e=window.__ktd.engine;
    return first.engine.disposed&&e!==first.engine&&e.mission.seed===first.seed&&e.mission.target.name===first.target;
  });
  expect(preserved).toBe(true);
  expect(navigations).toHaveLength(1);
  expect(errors).toEqual([]);
  await page.waitForFunction(()=>!sessionStorage.getItem('ktd-startup-pending'));
});

test('the same tab uses lighter graphics after reloading during a pending launch',async({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const button=await goToMenu(page);
  await page.evaluate(()=>{
    window.__ktd.engine.prepareCountryForStart=()=>new Promise(()=>{});
  });
  await enter(page,button);
  await page.waitForFunction(()=>sessionStorage.getItem('ktd-startup-pending')==='1'&&window.__ktd.engine.starting);
  await page.reload();
  await enter(page,button);
  await verifyPlayable(page);
  expect(errors).toEqual([]);
});

test('a graphics loss immediately after the first frame retries when the browser cannot restore it',async({page})=>{
  const button=await goToMenu(page);
  const supported=await page.evaluate(()=>{
    const e=window.__ktd.engine;
    const extension=e.renderer.getContext().getExtension('WEBGL_lose_context');
    if(!extension)return false;
    const draw=e.renderScene.bind(e);
    e.renderScene=function(){
      if(!this.starting&&this.mission&&!window.initialLiveFrame){
        window.initialLiveFrame={engine:this,seed:this.mission.seed};
        extension.loseContext();
      }
      return draw();
    };
    return true;
  });
  test.skip(!supported,'WebGL context loss extension unavailable');
  await enter(page,button);
  await expect(page.getByRole('status').filter({hasText:'Reconnecting graphics…'})).toBeVisible({timeout:45000});
  await verifyPlayable(page);
  expect(await page.evaluate(()=>{
    const first=window.initialLiveFrame,e=window.__ktd.engine;
    return first.engine.disposed&&e!==first.engine&&e.mission.seed===first.seed;
  })).toBe(true);
});
