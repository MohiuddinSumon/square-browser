/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Websites asking for the camera, microphone or location (Android; iOS asks by itself).
 * Rules, checked by `npm run check:permissions`:
 *   - every site is asked about separately, and nothing is allowed until the user says so
 *   - "Allow" lasts until the app closes and is never written to storage
 *   - "Don't Allow" lasts until a page loads, so a site can't ask again and again
 *   - every request gets exactly one answer, so a page never hangs waiting for us
 *
 * Dependency-free: `ask(origin, kinds)` shows the prompt, `askSystem(kinds)` gets Android's own
 * permission (both resolve to true or false), `respond(id, allow)` answers the page.
 */
export const createSitePermissions = ({ ask, askSystem, respond }) => {
  const allowed = new Set();
  const refused = new Set();
  const open = new Map(); // same question already on screen -> its answer

  const decide = async (origin, kinds) => {
    const keys = kinds.map((kind) => `${origin} ${kind}`);
    if (keys.some((key) => refused.has(key))) return false;
    if (!keys.every((key) => allowed.has(key)) && !(await ask(origin, kinds))) {
      keys.forEach((key) => refused.add(key));
      return false;
    }
    // Asked every time: Android's "Only this time" runs out while the app is open.
    if (!(await askSystem(kinds))) return false;
    keys.forEach((key) => allowed.add(key));
    return true;
  };

  return {
    handle: async ({ id, origin, kinds }) => {
      const question = `${origin} ${[...kinds].sort().join()}`;
      if (!open.has(question)) {
        open.set(question, decide(origin, kinds).catch(() => false).finally(() => open.delete(question)));
      }
      respond(id, await open.get(question));
    },
    /** A page started loading: a site that was refused may ask again. */
    forgetRefusals: () => refused.clear(),
  };
};
