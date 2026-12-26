# Floor Thirteen

First-person 3D browser game. Babylon.js, TypeScript, Vite, GitHub Pages.
`PLAN.md` is the source of truth. Its decisions are settled, so don't ask about them again.

## Rules
- Work one step at a time, in order. After step 3, stop until Zane has played it and says go.
- One pull request per step. Only Zane merges.
- Every floor is its own file using the shared floor interface (build, update, clean up). Adding or deleting one must not change another.
- Stacked rules are separate modules, and only combinations in the plan's table are allowed.
- Tunable numbers live in one config file, never inline.
- All run randomness comes from the seed. Never use `Math.random()` for gameplay.
- Everything is made in code: no outside models, textures or sounds.
- No blood, gore or swearing. Riddles never lie and never state the rule outright.
- Building lines are written, never spoken, and stay under 15 words.
- Must run well on a Chromebook: aim for 60 FPS, never below 30.
- Don't add anything listed under "Not in this version".
- Never skip or loosen a test to make it pass.

## Extra review checks
- The keycard is reachable from every spot, with every allowed stacked rule.
- Nothing can hit the player during the safe start or inside the elevator.
- Cleaning up a floor leaves no meshes, materials, sounds or listeners behind.
- The timer and riddle stay visible and never cover the middle of the screen.
- Timers, hit protection and the keycard reset between floors and runs.
