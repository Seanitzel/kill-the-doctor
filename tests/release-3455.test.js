import assert from 'node:assert/strict';
import test from 'node:test';
import {COUNTRIES} from '../src/game/international.js';
import {GameEngine} from '../src/game/engine.js';
import {powerOutages} from '../src/game/story-missions.js';

test('automatic and direct power outages share the four-country restriction', () => {
  const permitted = new Set(['nigeria', 'india', 'venezuela', 'uganda']);
  for (const country of [...COUNTRIES, {id:'default'}]) {
    for (const playMode of ['story', 'freestyle']) {
      const mission = {country, playMode, type:'standard', state:'investigate', blackoutCount:0};
      assert.equal(powerOutages(mission), permitted.has(country.id));
      const engine = {
        mission, npcs:[], blackout:0, audio:{sound(){}}, touchInput:{}, say(){}, notify(){},
      };
      GameEngine.prototype.triggerBlackout.call(engine, 5);
      assert.equal(engine.blackout, permitted.has(country.id) ? 5 : 0);
    }
  }
});
