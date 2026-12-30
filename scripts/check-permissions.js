/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Checks the rules for websites asking for the camera, microphone or location
 * (utils/sitePermissions.js). Run with: npm run check:permissions
 */
import assert from 'node:assert/strict';
import { createSitePermissions } from '../utils/sitePermissions.js';

const setup = ({ user = true, system = true } = {}) => {
  const state = { user, system, asked: 0, answers: {} };
  const rules = createSitePermissions({
    ask: async () => { state.asked += 1; if (state.user === 'error') throw new Error('x'); return state.user; },
    askSystem: async () => state.system,
    respond: (id, allow) => {
      assert.ok(!(id in state.answers), 'answered twice');
      state.answers[id] = allow;
    },
  });
  let id = 0;
  const request = async (origin, ...kinds) => { id += 1; const mine = id; await rules.handle({ id: mine, origin, kinds }); return state.answers[mine]; };
  return { state, rules, request };
};

const A = 'https://a.test/', B = 'https://b.test/';

{ // Allow lasts, but only for that site and that permission.
  const { state, request } = setup();
  assert.equal(await request(A, 'camera'), true);
  assert.equal(await request(A, 'camera'), true);
  assert.equal(state.asked, 1);
  await request(A, 'microphone');
  await request(B, 'camera');
  assert.equal(state.asked, 3);
  // Android's "Only this time" ran out.
  state.system = false;
  assert.equal(await request(A, 'camera'), false);
}
{ // A refused site can't ask again until a page loads.
  const { state, rules, request } = setup({ user: false });
  assert.equal(await request(A, 'camera'), false);
  assert.equal(await request(A, 'camera'), false);
  assert.equal(await request(A, 'camera', 'microphone'), false);
  assert.equal(state.asked, 1);
  rules.forgetRefusals();
  state.user = true;
  assert.equal(await request(A, 'camera'), true);
}
{ // Android said no: nothing is remembered as allowed.
  const { state, request } = setup({ system: false });
  assert.equal(await request(A, 'location'), false);
  state.user = false;
  state.system = true;
  assert.equal(await request(A, 'location'), false);
}
{ // The same question twice at once: one prompt, two answers. Errors count as "no".
  const { state, request } = setup();
  assert.deepEqual(await Promise.all([request(A, 'camera'), request(A, 'camera')]), [true, true]);
  assert.equal(state.asked, 1);
  assert.equal(await setup({ user: 'error' }).request(A, 'camera'), false);
}
console.log('Site permissions OK');
