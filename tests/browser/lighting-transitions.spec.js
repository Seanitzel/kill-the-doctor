import {devices, expect, test} from '@playwright/test';

const {defaultBrowserType, ...phone} = devices['iPhone 17 Pro Max landscape'];
test.use({...phone, browserName: defaultBrowserType, launchOptions: {}});

const views = [
  {
    country: 'russia',
    player: [-25.5, -13],
    eye: [-26.7, 1.46, -16],
    target: [-26, 2.7, 5],
    scan: [490, 510, 530, 550, 575, 600].map(x => [[x, 160], [x, 170], [x, 174], [x, 195]]),
  },
  {
    country: 'america',
    player: [0, 4],
    eye: [.65, 1.62, 10],
    target: [0, 2.9, -12],
    scan: [285, 300, 330, 355, 373].map(y => [[115, y], [123, y], [132, y], [144, y]]),
  },
];

for (const view of views) {
  test(`${view.country} keeps the lighting gradient across the former hard edge`, async ({page}) => {
    const renderErrors = [];
    page.on('pageerror', error => renderErrors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') renderErrors.push(message.text());
    });
    await page.addInitScript(country => {
      localStorage.setItem('ktd-northline-v1', JSON.stringify({
        internationalVersion: 3, playMode: 'story', storyReplayId: country, guidancePolicy: 2,
        settings: {quality: 'high', volume: 0, speech: false},
      }));
    }, view.country);
    await page.goto('/');
    await page.getByRole('button', {name: /ENTER THE HOSPITAL/}).click();
    await page.getByRole('button', {name: 'Skip story', exact: true}).click();
    await page.waitForFunction(() => window.__northline?.screen === 'game' && window.__northline.frame > 8);

    const levels = await page.evaluate(async ({player, eye, target, scan}) => {
      const engine = window.__ktd.engine;
      engine.renderer.setAnimationLoop(null);
      engine.playerPos.set(player[0], 0, player[1]);
      engine.setFloor(engine.levels[0].publicFloors.at(-1));
      engine.player.root.visible = false;
      for (const actor of engine.npcs) actor.visual.root.visible = false;
      engine.camera.position.set(...eye);
      engine.camera.fov = 55;
      engine.camera.lookAt(...target);
      engine.camera.updateProjectionMatrix();
      engine.updateLights();
      engine.renderScene();

      const frame = new Image();
      frame.src = engine.renderer.domElement.toDataURL();
      await frame.decode();
      const canvas = document.createElement('canvas');
      canvas.width = frame.width;
      canvas.height = frame.height;
      const context = canvas.getContext('2d');
      context.drawImage(frame, 0, 0);
      // Measure a strip across the known edge and the broader gradient around it.
      const rows = scan.map(row => row.map(([x, y]) => {
        const [r, g, b] = context.getImageData(
          Math.round(x * canvas.width / 1676), Math.round(y * canvas.height / 780), 1, 1
        ).data;
        return .299 * r + .587 * g + .114 * b;
      }));
      return rows[0].map((_, column) => rows.reduce((sum, row) => sum + row[column], 0) / rows.length);
    }, view);
    const range = Math.abs(levels[3] - levels[0]);
    expect(range).toBeGreaterThan(4);
    expect(Math.abs(levels[2] - levels[1])).toBeLessThan(range * .45);
    expect(renderErrors).toEqual([]);
  });
}
