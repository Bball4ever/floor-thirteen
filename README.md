# Floor Thirteen

You're stuck in an elevator in a building that shouldn't exist. Each time the doors open, there's a new floor with its own broken rule.

**Play it:** https://bball4ever.github.io/floor-thirteen/

The full design and progress are in [PLAN.md](PLAN.md).

## Working on it

Needs Node 22 or newer.

| Command | What it does |
|---|---|
| `npm install` | Install everything |
| `npm run dev` | Play locally while editing |
| `npm run typecheck` | Check types |
| `npm test` | Fast logic tests |
| `npm run build` then `npm run e2e` | Browser tests against the built game |

Every pull request runs all of these. Merging to `main` deploys the live site and then checks it.

## Handy addresses

- `?debug=1` opens the debug menu. Press Esc to get the mouse back and use it.
- `?seed=anything` replays the same run every time.

## Adding a floor

Add one `src/floors/<name>.floor.ts` file that follows `src/floors/types.ts`. It is picked up on its own, and `tests/unit/floors.test.ts` checks it. Deleting the file removes the floor. For a floor of several puzzle rooms in a row, start from `src/floors/suite.ts`, as `dinner-theater.floor.ts` does.
