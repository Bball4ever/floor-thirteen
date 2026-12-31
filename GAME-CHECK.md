# Game check

Most important first. P1 is a crash or lost progress, P2 works wrong, P3 hurts fun or clarity, P4 is speed, P5 is polish.

1. [P1][S] done | Skipping a floor and then losing on the next one writes a save the game can't read, so the run is gone | src/game/saved-run.ts:50 | allow skipped floors ahead of where the run picks up
2. [P2][S] done | A win only counts 2.6 seconds after stepping into the balloon, so leaving in between loses it | src/game/game.ts:750 | save the win at once, show the end screen after
3. [P2][S] todo | Closing the page while a skipped floor's doors shut uses up Wrong Floor without skipping | src/game/game.ts:392 | save once the floor is really skipped
4. [P3][S] todo | Every line stays 2.6 seconds, even one with 14 words | src/game/game.ts:418 | longer lines stay longer
5. [P3][S] todo | "New perk" replaces "You kept something from that floor" before anyone can read it | src/main.ts:89 | show one after the other
6. [P3][S] todo | On a short window the end screen is cut off and can't be scrolled | src/style.css:7 | same height limit and scrolling as the settings
7. [P4][S] todo | The whole scene is drawn at full speed while paused or on the title | src/main.ts:205 | draw less often while nothing moves
8. [P4][M] unsure | Dinner Theater draws the most of any floor (190 draws seen from its door, others 36 to 139) | src/floors/dinner-theater.floor.ts | needs a real Chromebook to tell if it matters

## Ideas for you to pick

Not built.

1. Pause, Title, Continue starts the same floor over with a full clock, which gets around going back a floor. It could count as a loss, or keep the clock.
2. Save how far you are in the roof's twelve-part escape room, so closing the page doesn't start it over.

## Not fully read

Only searched or skipped: Lost and Found, A Perfectly Normal Office, `finale.ts`, `kit.ts`, `mannequins.ts`, `debug.ts`, and most of the small puzzle helpers.
