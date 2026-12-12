import {expect, test} from '@playwright/test';

test('reopening Character Studio leaves no renderer listeners on shared resources', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('ktd-northline-v1', JSON.stringify({
    settings:{volume:0, speech:false}, upgrades:{n95:1}, loadout:{mask:true, maskType:'n95'},
  })));
  await page.goto('/');
  await expect(page.locator('.character-options img')).toHaveCount(3);
  const sample = () => page.evaluate(() => {
    const {assets, scene} = window.__ktd.engine;
    const resources = new Set();
    for (const root of [assets.male, assets.female, scene]) {
      root.traverse(o => {
        if (o.geometry) resources.add(o.geometry);
        for (const material of [].concat(o.material || [])) {
          for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
        }
      });
    }
    for (const cache of [assets.appearanceCache, assets.clothCache]) {
      for (const entry of cache.values()) resources.add(entry.texture);
    }
    // Three r180's renderer subscribes to disposal on upload. Count listeners
    // on the shared objects instead of relying on a browser-specific heap API.
    return [...resources].map(resource => resource._listeners?.dispose?.length || 0);
  });
  const baseline = await sample();
  expect(baseline.some(n => n > 0)).toBe(true);
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button',{name:'Character studio',exact:true}).click();
    const canvas = page.locator('.live-character-preview canvas');
    await expect(canvas).toBeVisible();
    await page.waitForFunction(() => document.querySelector('.live-character-preview canvas')?.height > 150);
    await page.getByRole('button',{name:/SAVE LOOK/}).click();
    await expect(canvas).toHaveCount(0);
    expect(await sample()).toEqual(baseline);
  }
  expect(errors).toEqual([]);
});
