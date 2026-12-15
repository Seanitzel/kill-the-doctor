import {expect,test} from '@playwright/test';

function expectSameComplexion([face,neck,chest]){
  for(const rgb of [face,neck,chest]){
    expect(rgb[0]).toBeGreaterThan(85);
    expect(rgb[0]).toBeGreaterThan(rgb[1]);
    expect(rgb[1]).toBeGreaterThan(rgb[2]);
  }
  for(const rgb of [neck,chest]){
    expect(Math.max(...rgb.map((channel,index)=>Math.abs(channel-face[index])))).toBeLessThanOrEqual(9);
  }
}

test.use({viewport:{width:1360,height:785},deviceScaleFactor:1});

test('the latex chest matches the visible face in Studio and under changing hospital lights',async({page})=>{
  const complexion='#ae7e5c';
  await page.addInitScript(skin=>{
    const appearance={name:'Mika',gender:'female',outfit:'latex',hairstyle:'afro',sunglasses:true,purse:true,skin};
    localStorage.setItem('ktd-northline-v1',JSON.stringify({
      character:'custom',ownedOutfits:['latex'],appearance,customAppearance:appearance,
      internationalVersion:3,storyReplayId:'america',playMode:'story',guidancePolicy:2,
      settings:{quality:'high',volume:0,speech:false},
    }));
  },complexion);
  await page.goto('/');
  await page.getByRole('button',{name:'Character studio',exact:true}).click();
  await page.getByRole('button',{name:'Outfit',exact:true}).click();
  const preview=page.locator('.live-character-preview canvas');
  await preview.evaluate(el=>{
    el.style.width='420px';
    el.style.height='420px';
    el.style.maxHeight='none';
  });
  await page.waitForFunction(()=>!!document.querySelector('.live-character-preview canvas')
    ?.__vueParentComponent?.setupState.avatar?.model);
  const studio=await preview.evaluate(el=>{
    const state=el.__vueParentComponent.setupState;
    state.draw();
    const gl=state.renderer.getContext(),pixel=new Uint8Array(4);
    return [[184,76],[195,101],[186,123]].map(([x,y])=>{
      gl.readPixels(Math.floor(x*el.width/420),el.height-1-Math.floor(y*el.height/420),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      return Array.from(pixel.slice(0,3));
    });
  });
  expectSameComplexion(studio);

  await page.getByRole('button',{name:'Close dialog'}).click();
  await page.getByRole('button',{name:/ENTER THE HOSPITAL/}).click();
  await page.getByRole('button',{name:'Skip story',exact:true}).click();
  await page.waitForFunction(()=>window.__northline?.screen==='game'&&!window.__northline.paused);
  const gameplay=await page.evaluate(async()=>{
    const {engine}=window.__ktd;
    const {PointLight}=await import('/node_modules/.vite/deps/three.js');
    engine.renderer.setAnimationLoop(null);
    engine.setFloor(0);
    engine.playerPos.set(-26.3,0,12);
    engine.yaw=0;
    const avatar=engine.player;
    avatar.root.position.copy(engine.playerPos);
    avatar.root.rotation.y=0;
    for(let i=0;i<40;i++)avatar.animate(i/60,0,1/60);
    engine.updateCamera(.1,true);
    avatar.root.visible=true;
    const camera=engine.camera;
    camera.position.set(-26.3,1.54,13.62);
    camera.lookAt(-26.3,1.48,12);
    camera.fov=34;
    camera.updateProjectionMatrix();
    engine.updateLights();

    const gl=engine.renderer.getContext(),pixel=new Uint8Array(4);
    function sample(){
      engine.renderScene();
      return [[639,248],[674,342],[658,473]].map(([x,y])=>{
        gl.readPixels(Math.floor(x*gl.drawingBufferWidth/1360),
          gl.drawingBufferHeight-1-Math.floor(y*gl.drawingBufferHeight/785),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return Array.from(pixel.slice(0,3));
      });
    }
    const base=sample();
    const warmLamp=new PointLight('#ffac65',9,.73,2);
    warmLamp.position.set(-26.3,1.37,12.43);
    engine.scene.add(warmLamp);
    const underLamp=sample();
    return {base,underLamp,skin:engine.playerProfile.skin,outfit:engine.playerProfile.outfit,glError:gl.getError()};
  });
  expect(gameplay).toMatchObject({skin:complexion,outfit:'latex',glError:0});
  expectSameComplexion(gameplay.base);
  expectSameComplexion(gameplay.underLamp);
});
