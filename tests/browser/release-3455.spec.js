import {devices, expect, test} from '@playwright/test';

const {defaultBrowserType, ...device} = devices['iPhone 17 Pro Max landscape'];
test.use({...device, browserName: defaultBrowserType, launchOptions:{}});

async function enter(page, country) {
  await page.addInitScript(id => {
    localStorage.setItem('ktd-northline-v1', JSON.stringify({
      internationalVersion: 3, playMode:'story', storyReplayId:id, guidancePolicy:2,
      settings:{quality:'high', volume:0, speech:false},
    }));
  }, country);
  await page.goto('/');
  await page.getByRole('button', {name:/ENTER THE HOSPITAL/}).click();
  await page.getByRole('button', {name:'Skip story', exact:true}).click();
  await page.waitForFunction(() => window.__northline?.screen === 'game');
}

test('phone exterior prompts and the collapsible Disguise & Evidence checklist clear the controls', async ({page}, info) => {
  await page.setViewportSize({width:876, height:346});
  await enter(page, 'china');
  await page.evaluate(() => {
    const engine = window.__ktd.engine;
    engine.renderer.setAnimationLoop(null);
    engine.playerPos.set(1.5,0,36.2);
    engine.player.root.position.copy(engine.playerPos);
    engine.nearestInteractable = () => ({type:'exit', label:'Leave hospital', x:1.5, z:34.5});
    engine.emitHUD();
    engine.updateCamera(.1, true);
    engine.updateLights();
    engine.renderScene();
  });
  await expect(page.getByRole('button', {name:/PHONE \/ MUSIC/})).toBeVisible();
  await expect(page.getByRole('button', {name:/Leave hospital/i})).toBeVisible();
  const overlaps = (a,b) => a.x < b.x + b.width && a.x+a.width > b.x && a.y < b.y+b.height && a.y+a.height > b.y;
  const bounds = selector => page.locator(selector).boundingBox();
  expect(overlaps(await bounds('.phone-launch'), await bounds('.interaction-prompt'))).toBe(false);
  expect(overlaps(await bounds('.special-assignment-hud'), await bounds('.phone-tools'))).toBe(false);
  for (const element of ['.phone-stance', '.phone-move', '.player-status']) {
    expect(overlaps(await bounds('.china-status'), await bounds(element)), element).toBe(false);
  }
  const checklist = page.getByRole('complementary', {name:'Disguise & Evidence checklist'});
  await expect(checklist.locator('.china-checks > span')).toHaveCount(6);
  const last = await checklist.locator('.china-checks > span').last().boundingBox();
  const card = await checklist.boundingBox();
  expect(last.y + last.height).toBeLessThanOrEqual(card.y + card.height);
  expect(await checklist.evaluate(node => node.scrollHeight <= node.clientHeight + 1)).toBe(true);
  const character = await bounds('.player-status');
  await page.getByRole('button', {name:'Collapse checklist'}).tap();
  await expect(checklist).toBeHidden();
  await expect(page.getByRole('button', {name:'Expand checklist'})).toHaveAttribute('aria-expanded','false');
  expect(await bounds('.player-status')).toEqual(character);
  await page.getByRole('button', {name:'Expand checklist'}).tap();
  await expect(checklist).toBeVisible();
  const windows = await page.evaluate(() => {
    const lit = [];
    window.__ktd.engine.hospitals[0].group.traverse(o => {
      const m = o.material;
      if (m?.name === 'Illuminated facade window') lit.push({
        color:m.emissive.getHexString(), transparent:m.transparent, opacity:m.opacity, depthWrite:m.depthWrite,
      });
    });
    return lit;
  });
  expect(windows).toEqual([{color:'f4f8ff', transparent:true, opacity:.375, depthWrite:false}]);
  expect(await page.evaluate(() => {
    const glow=window.__ktd.engine.hospitals[0].group.getObjectByName('Chinese facade window glow');
    return glow?.material.transparent&&glow.count>0&&!glow.castShadow;
  })).toBe(true);
  await info.attach('phone-hud', {body:await page.screenshot(), contentType:'image/png'});
});

for (const country of ['nigeria','india','venezuela','uganda']) {
 test(country+' uses the dim player-local motion fixtures, including flicker and outages', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type()==='error') errors.push(message.text()); });
  await enter(page, country);
  const result = await page.evaluate(() => {
    const e = window.__ktd.engine;
    e.renderer.setAnimationLoop(null);
    e.floor = 0;
    e.playerPos.set(27,0,12);
    e.updateCamera(.1, true);
    e.updateLights();
    const field = e.steadyLighting, fixtureBefore = e.overhead.position.clone();
    e.camera.updateMatrixWorld(true);
    const camera = e.camera.matrixWorld.clone();
    e.playerPos.set(27,0,-6);
    e.updateLights();
    const followsPlayer = e.overhead.target.position.distanceTo(e.playerPos) < .01;
    const fixed = field.uniforms.ktdSteady.value;
    const fixtureChanged = !fixtureBefore.equals(e.overhead.position);
    const ambient = e.ambient.intensity;
    e.life.flicker = {fixture:e.overhead.position.clone(), start:e.mission.elapsed, floor:0, duration:2};
    e.life.flickerLevel = () => .25;
    e.updateLights();
    const flicker = [e.localLights[0].intensity, e.overhead.intensity];
    e.renderScene();
    e.triggerBlackout(5);
    e.updateLights();
    e.renderScene();
    return {fixed, fixtureChanged, followsPlayer, ambient, flicker, dark:e.blackout, outage:e.ambient.intensity, cameraStable:camera.equals(e.camera.matrixWorld)};
  });
  expect(result).toEqual({fixed:0, fixtureChanged:true, followsPlayer:true, ambient:.95, flicker:[2.5,4.5], dark:5, outage:.14, cameraStable:true});
  expect(errors).toEqual([]);
 });
}
