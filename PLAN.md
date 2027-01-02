# Floor Thirteen: Game Plan

## The game in one paragraph
You're stuck in an elevator in a building that shouldn't exist. Each time the doors open, there's a new floor with its own broken rule. Find the keycard and get back before the doors close. Survive 12 floors that get harder on the way up, then beat Floor 13. First person, 3D, plays in a browser, and a full run takes about 10 minutes.

## Decisions already made
Treat these as settled. Don't ask about them again.

| Topic | Decision |
|---|---|
| Tone | Creepy and funny mix. The jokes let you relax right before a scary floor. |
| Losing | On Easy, you try the same floor again. On Normal and Hard, you go back one floor, and losing several in a row keeps sending you back. (Zane's change.) Unlocked perks are kept. |
| Winning | Clear 12 floors, then beat Floor 13. |
| First full version | 12 different floors plus Floor 13. No repeats within a run. |
| Scares | Tension and surprise. No blood or gore, no swearing. |
| Players | Single player only. |

## Core loop
1. Doors open. A written riddle about the floor appears and stays visible until you leave.
2. The timer starts. It's always on screen, and also on a display above the elevator doors.
3. Find the keycard and carry it back into the elevator.
4. Doors close. Next floor.

### What's always on screen
- **Timer:** top center, counting down the seconds until the doors close. It turns red and ticks for the last 10 seconds. Any lost time pops up next to it, like "-5".
- **Riddle:** one to three short lines at the top left, with where to go and your notes right under it, so everything to read is in one place. (Zane's change: it used to be under the timer, away from the notes.) Never covering the middle of the screen. It's also on a sign inside the elevator.
- **Keycard icon:** lights up once you have it.

### The timer is your health
- There is no health bar. Getting hit costs 5 seconds (10 on Hard) and sends you back to the elevator doorway. If you had the keycard, you lose it, and it goes back where you found it. On Floor 13 you lose only the newest one.
- After a hit, you can't be hit again for 2 seconds.
- When the timer reaches zero, the doors close without you and you lose the floor.
- Smaller mistakes cost 5 seconds and don't move you. On Perfectly Normal Office they cost 15.
- Wrong keycards cost more each time: 10, 20, then 30 seconds. On Motion Lights and Budget Cuts it's 20, 30, then 40. On Floor 13 it's always 5. (Zane's change: guessing used to be faster than solving.)

### Time per floor
| Floors | Starting time |
|---|---|
| 1 to 4 | 90 seconds |
| 5 to 8 | 75 seconds |
| 9 to 12 | 60 seconds |
| 13 | 430 seconds (Zane's change: it has a long puzzle now) |

**Order:** each third of a run draws from four floors, in any order. Floors 1 to 4: Wet Floor, Dinner Theater, The Long Hallway, Budget Cuts. Floors 5 to 8: Chess Club, Perfectly Normal Office, Lost and Found, Nobody Here. Floors 9 to 12: Staff Only, Motion Lights, Copycat, The Carnival. (Zane's change: it used to be fully random.)

Floors 1 to 12 each have only their own rule, in every mode. Rules first meet on Floor 13. (Zane's change: later floors used to get extra rules on top.)

These are starting numbers. Keep them in one config file so they're easy to tune. Any floor can have its own time bonus if it needs one.

### Difficulty
| Mode | What it changes |
|---|---|
| Easy | No clock on the first two floors, 30 more seconds on the rest, and hints. Without a clock, hints are free |
| Normal | No hints. The tables above. Losing sends you back a floor |
| Hard | No hints, 10 fewer seconds on every floor, hits cost 10 seconds instead of 5, and losing sends you back a floor |

A hit costs the keycard in every mode. On Easy, losing a floor means trying that same floor again, with a new puzzle. (Zane's changes.)

Perks and wins count the same in every mode.

## The 12 floors
Every floor starts with a few safe seconds, so you can read the riddle and look around before anything can hit you. The game never explains the rule outright. The riddle and what you see happening are the only clues.

| # | Name | The broken rule | What costs time |
|---|---|---|---|
| 1 | The Carnival | Four games in a row. The ones who run them are part of the puzzle: a strongman who walks straight at you, and a mime who does everything you do. | Being caught |
| 2 | Staff Only | Laundry, mail and clocks. Every room holds a piece of the last one. | Nothing |
| 3 | Chess Club | The floor is a giant chessboard. Each time you step onto a new square, one piece moves. Its next target square glows. | Being captured |
| 4 | Perfectly Normal Office | An escape room with three locked rooms. Small noises make you doubt it. | Nothing |
| 5 | Motion Lights | The lights only stay on while you're moving. Something shuffles closer in the dark. | Being touched |
| 6 | Dinner Theater | A kitchen, a greenhouse and a stage. What you cook and light is what you need at the end. | Nothing |
| 7 | Wet Floor | Every tile falls shortly after you step on it, so you can't go back the way you came. A fall brings the tiles back, but never what you sank. | Falling |
| 8 | Budget Cuts | You keep shrinking. Coffee cups make you bigger again. Desks become cliffs. | Being stepped on by a wandering chair |
| 9 | Copycat | A copy of you repeats your exact path, 5 seconds behind. The trip back is the hard part. | Touching your copy |
| 10 | The Long Hallway | Each stretch never ends unless you move the way its picture does. | Wasted time only |
| 11 | Lost and Found | A room with 60 keycards. Only one is real. Three short notes describe it. | Grabbing a fake |
| 12 | Nobody Here | Something invisible sneaks up behind you. It makes no sound, and only its footprints show. It stops once it gets what it wants. | Being caught |
| 14 | Department Store | Four small puzzles on the walls: bulbs, ropes, pipes and shirts. The mannequins creep up while you work, and back away when you stare. | A mannequin reaching you |

### Riddles
Riddles are always written, never spoken. A good one is confusing at first and obvious once you get it. It must never be a lie, and never just state the rule.

| Floor | Riddle |
|---|---|
| The Carnival | Every game here is fair. Nobody said to whom. |
| Staff Only | Guests aren't allowed back here. Look how long you've stayed. |
| Chess Club | You move, they move. Nobody said you were the king. |
| Perfectly Normal Office | Nothing is wrong here. Except, maybe, your answers. |
| Motion Lights | Rest, and you'll be in the dark. |
| Dinner Theater | Dinner is a show. The show is late for dinner. |
| Wet Floor | You'll never take the same step twice. |
| Budget Cuts | It's not that your problems are getting bigger. |
| Copycat | Your past is catching up with you. |
| The Long Hallway | It's not how far you go. It's how you go. |
| Lost and Found | Fifty-nine liars and one honest card. |
| Nobody Here | Nobody is here. Nobody is very upset. |
| Department Store | It's rude to stare. Do it anyway. |
| Floor 13 | You've met most of them. The rest were waiting here. |

Each stacked rule adds its own line under the floor's riddle:

| Stacked rule | Extra line |
|---|---|
| Mannequins | The staff only work when nobody's watching. |
| Gravity Flip | Mind your head. And the ceiling. |
| Copycat | Someone here really admires your footsteps. |
| Bad Lights | Maintenance knows about the lights. Maintenance is scared. |

With two stacked rules, the riddle can take three lines.

### Stacked rules
**Not used in runs anymore.** Zane wants no combinations before Floor 13. They stay in the debug menu, and Floor 13 uses the same four lines and enemies.

Four floor rules can be added on top of other floors: **Mannequins**, **Gravity Flip**, **Copycat** and **Bad Lights** (flickering, but never fully dark).

Only use the combinations below. Anything else risks an unfair or impossible floor.

| Floor | Allowed extra rules |
|---|---|
| The Carnival | None. The strongman and the mime are company enough. |
| Staff Only | None. It's long enough. |
| Chess Club | Bad Lights |
| Perfectly Normal Office | None, ever. That's the joke. |
| Motion Lights | Mannequins, Copycat |
| Dinner Theater | None. It has no enemies. |
| Wet Floor | Bad Lights |
| Budget Cuts | Mannequins, Bad Lights |
| Copycat | Mannequins, Gravity Flip, Bad Lights |
| The Long Hallway | Mannequins, Bad Lights |
| Lost and Found | Mannequins, Copycat |
| Nobody Here | Copycat, Bad Lights |
| Department Store | None. It has mannequins already. |

When gravity flips, enemies flip too.

## Floor 13
- Looks like a wrecked mix of the floors you just cleared.
- Needs 3 keycards instead of 1. One long puzzle leads to all of them: two puzzles from earlier floors, then a riddle for the card, in the front, the middle and the back. Dropping a card doesn't stop the puzzle.
- Two rules at once, chosen because they make each other worse. It starts with one pair, never one with the mannequins, and each keycard brings a new one after a calm 3 seconds, except the last one, so nothing new starts on the way home. A visit gets 3 of these and never the same one twice. Exactly one of the 3 is a Locked pair. (Zane's change: it used to be one rule at a time, swapped every 20 seconds, and it was the easiest floor.)

The Librarian only lives here now: Quiet Please is gone, but she moved in. The mannequins also have their Department Store back. **Noise** is the Librarian's rule: sprinting and jumping fill a meter, and she comes when it is full.

| Pair | Why it's trouble |
|---|---|
| Copycat + Noise | You want to run from your own footsteps, but the noise brings the Librarian. |
| Mannequins + Budget Cuts | The smaller you get, the harder they are to outrun. Coffee helps. |
| Mannequins + Copycat | You want to look behind you and keep moving. |
| Copycat + Motion Lights | Doors only open if you stand still in the dark. |
| Locked + Noise | Every trip with a tool is a long, quiet walk. |
| Locked + Budget Cuts | Small people can't reach the tables either. |
| Locked + Copycat | Carrying things back and forth means crossing your own path. |
| Locked + Motion Lights | Stop to think, and it gets dark. |

- **Locked:** a padlock in the middle of the building keeps every stand shut. Its riddle says which of the five things on the tables opens it. (Zane's idea: the escape room, with anything but the mannequins.)
- Nothing ever turns upside down. (Zane's change: gravity used to be in three of the pairs.) There are never any spikes. Losing a keycard doesn't bring an old pair back.
- **Ending:** the doors open on the roof, in the sun, with portraits of everyone who works there. Name the manager, or walk past. The gate opens after an escape room of twelve parts, with no enemies and no clock. You leave by hot air balloon. (Zane's change: it used to be the lobby. Now that is where a run starts.)
- **Ending from the second win on:** the same roof at night. Mannequins line the way and turn to face you whenever you look away. They never hurt you. Where the balloon was is another elevator, and you got the job.

## Perks
Perks unlock from your total floors cleared across every run. You equip one before a run. Your first win opens a second slot.

| Total floors cleared | Perk | Effect |
|---|---|---|
| 3 | Good Shoes | Move 10% faster |
| 8 | Thick Skin | First hit each run costs no time |
| 15 | Coffee | Sprint recharges faster |
| 25 | Door Stop | Once per run, hitting zero gives you 10 more seconds |
| 40 | Good Eyes | Every card, real or fake, glows through walls for 3 seconds when the doors open |
| 60 | Wrong Floor | Skip one floor per run. Doesn't work on 13. |

## Look and sound
- Simple, clean shapes built in code. No outside asset packs.
- Office beige and hotel carpet colors, with one strong accent color per floor.
- The elevator stays cozy and looks the same every time. It's the safe place.
- The building has a personality: cheerful, polite and clearly hiding something. It only speaks in writing, through riddles, signs and the game over screen. No voice or speaker. Lines stay under 15 words.
- Sounds are made in code: ding, doors, footsteps, warnings, final 10 second ticking.

## Controls and settings
- WASD to move, mouse or trackpad to look, Shift to sprint, Space to jump, E to interact, Esc to pause.
- Looking around is mouse only. Esc pauses. (Zane's change: arrow-key looking is gone.)
- Settings: remap keys, look sensitivity, volume, riddle text size, reduced motion (gravity flips fade instead of spinning the camera), reset the whole game with a confirmation.

## Tech
- Babylon.js, TypeScript and Vite. New GitHub repo named `floor-thirteen`, deployed to GitHub Pages.
- Must run well on a Chromebook: aim for 60 FPS and never below 30.
- Saves go in browser local storage.
- **Every floor is its own file** using one shared floor interface (build, update, clean up). Adding or deleting a floor must not require changes to other floors.
- Stacked rules are separate modules that can attach to any allowed floor.
- Random runs use a seed, so a buggy run can be replayed.
- A debug menu at `?debug=1` can jump to any floor, add any stacked rule, freeze the timer and show FPS.

## Build steps
One pull request per step. Each step must be playable on the live site before the next one starts.

1. **Setup (done):** repo, Babylon.js project, deployment, automatic checks, empty room you can walk around in.
2. **Elevator (done):** doors, timer, riddle display, keycard, hits, winning and losing a floor, debug menu.
3. **Department Store (done):** the mannequin floor in plain gray boxes.

**STOP HERE. Wait for Zane to play it and say go.** Tests can't tell whether it's fun.

4. **Run system (done):** random floor order, seeds, time tiers, title, pause and game over screens. Until all 12 floors exist, a run uses the floors that are finished.
5. **Floors, batch 1 (done):** Upside Down, Chess Club, Perfectly Normal Office.
6. **Floors, batch 2 (done):** Motion Lights, Quiet Please, Wet Floor, Copycat.
7. **Floors, batch 3 (done):** Budget Cuts, The Long Hallway, Lost and Found, Small Talk.
8. **Stacked rules (done):** all four, using the allowed table.
9. **Floor 13 and the ending (done).**
10. **Perks and saving (done).**
11. **Look, sound, signs and jokes (done)** across the whole game.
12. **Settings, balance and speed (done):** full settings menu, timer tuning, Chromebook performance, bug fixes.

Zane's picks after the first full version:

13. **Creepy poses (done):** the mannequins stand in unsettling ways. Nothing else about them, or any other enemy, changes.
14. **Gentle first floor (done):** a short practice floor with nothing dangerous on it. New players get it before Floor 1, and anyone can pick it from the title screen. It doesn't count toward the run or perks.
15. **Easy, Normal and Hard (done):** picked on the title screen. Normal is the game as it was.
16. **A different ending (done)** from the second win on. The lobby is dark, the staff watch you leave, and the street has been replaced by another elevator.

Zane's picks after playing the finished game ("solving the puzzles is the most fun part, it's like an online escape room"):

### Puzzles on every floor
Enemies stay exactly as they are. Every floor also gets something to work out. Answers change with the seed, so a floor can't be memorized. Where these differ from the tables above, this section wins.

| Floor | Puzzle | Wrong answer |
|---|---|---|
| The Carnival | Three rounds of cups, a strongman to walk over four weights, a mime to lead onto its mark, and tents where one sign lies. | The round starts again |
| Staff Only | Logic puzzles: shirts, signs, levers and a route, then a clock and a word. | A new set of signs, or 5 seconds at the clock |
| Chess Club | Every card has a chess piece. The clue is a riddle about how one of them moves. | Fake card, 5 seconds |
| Perfectly Normal Office | A real escape room with three locked rooms, no danger and 240 seconds or more. Count things for a code, set a clock from a memo, then press pictures in the order of three riddles. | 5 seconds for each wrong try |
| Motion Lights | Every card has a symbol. The right one is on the walls in paint that only shows in the dark. | Fake card, 5 seconds |
| Dinner Theater | Logic puzzles: weights, hidden colors, ropes and lamps, then two names for the door. | 5 seconds |
| Wet Floor | Fish are painted on the walls. The number swimming toward the elevator is the number of the card. | Fake card, 5 seconds |
| Budget Cuts | The fine print near the floor is only readable while small. It's a sum that gives the number of the card. | Fake card, 5 seconds |
| Copycat | Two floor buttons must be down at once. Your copy presses one while you press the other. | Wasted time |
| The Long Hallway | Three stretches that never end unless you move like the picture beside them: backward, sideways, hopping, looking up or looking down. The old signs are gone. | Wasted time |
| Lost and Found | 60 cards, mixed up and scattered. Three hidden notes each give a rhyming verse with its last word missing: one for color, one for shape, one for stripes. Other colors and shapes turn up in the verses, but only as what the card is not. | Fake card, 5 seconds |
| Small Talk | Every desk has a portrait. Gossip says whose desk it is, by glasses, hat and mustache. | Fake card, 5 seconds |
| Floor 13 | Glass covers every stand until that part's two puzzles are solved. Then every keycard has its own "what am I?" riddle, with fakes on the other stands. | Fake card, 5 seconds |

- The clue is written under the floor's riddle, in under 15 words, unless finding it is the puzzle.
- Thinking takes time, so floors get a time bonus, kept in the config file.
- A solved lock stays solved after a hit. The keycard still goes back.
- Nothing is told by color alone.

17. **Riddle cards (done):** pictures and cards drawn in code, clues on screen, and the puzzles for Department Store, Upside Down, Chess Club, Wet Floor and Small Talk.
18. **The Long Hallway and Lost and Found (done)**, rebuilt as puzzles.
19. **Puzzles that use the floor's own rule (done):** Motion Lights, Quiet Please, Budget Cuts and Copycat.
20. **The escape room (done):** Perfectly Normal Office.
21. **Floor 13 riddles (done).**

Zane's picks after playing with the puzzles ("so much more fun"):

### Harder, with things to carry
Where this differs from anything above, this section wins.

- **Objects.** Some puzzles have things to pick up, with the same key as keycards. You carry one at a time. Picking up another sends the first back where it was, and anything put down can be taken back, so nothing can get lost. What you carry shows under the keycard icon. You keep it after a hit unless its floor says otherwise.
- **Perfectly Normal Office.** Still three rooms and no danger, now with objects.
  1. A riddle says what the key is hidden under. Looking in the wrong place costs 5 seconds. The key opens a drawer with a fuse in it. Counting things opens the fuse box. The fuse opens the door.
  2. Two notes can be read, and the third is blank until it is warmed. The three together give the time for the clock on the door.
  3. Six objects lie around the room. Three stands each have a riddle. Put the right object on each and pull the lever.
- **Department Store.** Three mannequins instead of eleven. Five pieces of clothing are lying around, and two of them belong to nobody. The dummies stand on plinths and never move. Three hidden notes give clues about which dummy in the shop window wears what. Dress all three, then ring the bell. That opens the case with the only keycard.
- **Chess Club.** One keycard, in a locked case. Six squares on the board have symbols. A riddle says which piece you are and where you start, and you claim the one symbol that piece could move to. The other pieces don't count for this, and they never stand on a symbol. Three moves in a row open the case. A wrong one starts a new puzzle. Being captured doesn't. Charts by the door show how every piece moves.
- **Wet Floor.** One keycard, in a locked case. Some tiles have pictures. A riddle says what kind of thing to sink. Sinking all three opens the case, and sinking a wrong one costs 5 seconds. There is always a way to sink all three and still walk home. Only the tile under your middle counts as sunk by you. A fall brings every tile back, but whatever you sank stays sunk, and an open case stays open.
- **Nobody Here** replaces Small Talk. Something invisible hunts you, and only its footprints show. A poem in the notebook is missing three words, and a riddle for each word is hidden somewhere in the room. Nothing can be picked up until all three are found. All three words together fit only one of the six things on the desks. Carry that thing and let it catch you: it calms down and the case opens. The wrong thing is a normal hit, and goes back where it was. It is slower than walking, so signs can be read.
- **Floor 13.** A new rule, **Locked**, can be paired with the Librarian, shrinking, the copy or the lights, but never the mannequins. Every stand is locked, real or fake, so the locks give nothing away. One riddle says which tool opens them all. Each visit has exactly one of these pairs, and never last, since there would be nothing left to lock.
- **Everything else gets harder.** Upside Down asks for a sum. Motion Lights shows every wrong answer instead of the right one, with a new clue. Quiet Please has four books. Budget Cuts splits its sum over two walls. Copycat needs two pairs of buttons. More riddles everywhere.
- Floors get more time where the puzzle needs it. A wrong answer costs 5 seconds unless it says otherwise above.

22. **Objects, and a better escape room (done).**
23. **Department Store (done):** dress the window.
24. **Nobody Here (done).**
25. **Chess Club and Wet Floor (done).**
26. **Harder puzzles and more riddles** on the other floors (done).
27. **Floor 13:** the Locked pairs (done).
28. **A poem and rhymes (done):** Nobody Here and Lost and Found.
29. **Floor 13 stays the right way up (done).**

### Steps 30 to 34: find the clues, and a better look (Zane's request)
Zane asked for a check of every room, no more banners on the walls, clues you have to find, and better graphics that stay simple. Every room had a puzzle already, but most clues could be read off a wall without looking for them.
- Clues hide in things you can search: drawers, bins, plants, crates, suitcases, armchairs, boxes and coats. Where they are changes every visit, and some places are empty. An empty one costs nothing but the walk, and the building makes a joke, which is where the old joke posters went.
- Each clue found goes into a notebook at the bottom left of the screen, and stays there after a hit.
- What a lock or a dial is for may still be written on it. That is a question, not a clue.

30. **The clue hunt (done):** hiding places and the notebook, first in Lost and Found and Nobody Here.
31. **Clues to find, part 2 (done):** a real shop window for the Department Store, and hidden clues in Upside Down, Chess Club and Wet Floor. Chess Club's wall charts become a rulebook on a table.
32. **The library escape room (done):** Quiet Please is rebuilt around stories nearly everyone knows. Every book also has a summary on its back cover, shown when you walk up to it, so nobody needs to have read it. The noise meter and the Librarian stay. Six of nine stories are out each visit.
    1. Three torn pages are hidden, each with a famous line. Pull out the books they came from, in page order.
    2. Those three stories each lost something. Bring the right thing to each book. Three other things are lying around, too.
    3. The last bookcase asks for three numbers, one from each of the other stories. Then it slides open, and the keycard is behind it.
    - Every wrong try costs 5 seconds and makes noise. Pulling books and putting things down makes a little, and a knocked-over pile nearly fills the meter. Fallen piles are stacked again when you aren't near.
33. **Clues to find, part 3 (done):** In Perfectly Normal Office, the riddle about the key and two of the notes about the time are hidden. In Budget Cuts, two memos are taped under desks, where only small people can read them. In The Long Hallway, a guest left something before each gate, with what they have to say. The last joke posters are gone, except in the practice room, and their lines moved into the elevator and the empty hiding places.
34. **A better look (done):** brighter ceilings, soft shadows where things and walls meet the floor, and real furniture in place of plain blocks: shelves full of books, goods and files, desks with drawers, tables with legs, crates with slats, framed partitions and wall lamps. Everything that stands still is drawn together, so it stays fast.

### Pitch-ready
Zane asked whether the game could be pitched as it is, and for a deeper look. The honest answer was no. What was missing:
- **Nothing helps a stuck player.** Escape rooms always sell or give hints, from vague to plain. Here, being stuck meant losing.
- **Every note matters.** A real puzzle has things to rule out. Zane later took every useless note out: things to rule out are fair, but no note may mislead.
- **Five rooms are too simple** once you know the trick: Copycat, Motion Lights, The Long Hallway, Wet Floor and Budget Cuts.
- **Nothing ties the floors together.** There was no question to carry through a run, and no reason to care who runs the building.
- **Closing the tab loses the run.**

Rules for all of it: one answer per puzzle, nothing you have to know from outside, and nothing that lies, ever.

35. **The front desk (done):** only on Easy, a key that buys a hint about whatever comes next. Three per part of a puzzle: a nudge, a bigger nudge, then the plain answer, for 5, 10 and 15 seconds. The offer lights up after 40 seconds without getting anywhere.
36. **Useless information (done, and taken out again):** true notes that don't matter, mixed in with the ones that do. The notebook stops saying how many clues there are, and says when you have enough.
37. **Copycat and Motion Lights, harder (done):** pictures on the buttons and a riddle for which two belong together. In Motion Lights, sentences in the dark that are all false.
38. **The Long Hallway, Wet Floor and Budget Cuts, harder (done):** two pictures on every gate, near misses among the tiles, and memos that are out of date.
39. **Who runs this place (done):** each cleared floor gives one line about whoever is in charge. In the lobby, you say who it is.
40. **Pick up where you left off (done):** a run survives closing the tab.
41. **Another look at the graphics (done):** whatever still looks plain.

### The escape hotel
Zane's idea: stop being separate escape rooms and become one connected hotel, and the hardest one there is. The floors stay as they are. What's new is everything between them.

Rules for all of it: every puzzle has one answer, and tests prove it. Whatever is needed to finish a run can always be found again. Puzzles off the main path are optional, and pay for themselves.

42. **From the lobby to the roof (done):** a run starts in the lobby, which replaces the practice floor. No clock there. Four optional puzzles, each earning a perk for this run. A run ends on the roof. The manager's portraits move there.
43. **The big lock (done):** every floor gives you a keepsake, kept on a shelf in the elevator. On the roof, a machine wants some of them back. (Changed in step 53.)
44. **The elevator is a puzzle (done):** a keypad and three hatches. The codes are on the backs of the keepsakes, and each hatch has its own rule for the order. The elevator waits while you work.
45. **Tools you keep (done):** a flashlight and a screwdriver from the hatches. The backs of later keepsakes need them, and so do hidden ink and loose panels on later floors.
46. **The floor between (done):** the last hatch holds a button for a floor that isn't on the list. Four rooms, each opening the next one, with no clock and nobody there.
47. **More than one puzzle per room (done):** Upside Down, Motion Lights and Copycat only had one kind of puzzle. Each gets another, picked by the seed. Every floor also gets an optional safe on a wall, with one of twelve kinds of question.
48. **The last guest (done):** whoever you met on the floor between waits in the balloon. Finding the whole story earns the best ending. A hotel cat hides on every floor, and comes along if you pet it often enough. The end screen counts what you found, and the plaque in the elevator changes every floor.

If unsure: optional, fair, and harder.

### One clue leads to the next
Zane's request: more like an escape room. No boxes or suitcases. Things on the walls, a key hidden in a lamp after a puzzle, every floor with its own flair, and no more finding every clue before you can start. The full list of ideas is in `FUN-LIST.md`. Where this section differs from anything above, this section wins.

Rules for all of it:
- **The trail.** Every room is a chain. The line at the top is always the clue for what to do right now. Solving it reveals the next one. The first clue is there when the doors open.
- **Nothing to hunt for.** Nobody searches furniture anymore. What a clue points to is in plain sight, on a wall or standing in the room. Working out which one is the puzzle.
- **No crates, boxes, suitcases or bins to search,** on any floor or in the lobby.
- **At least three different puzzles per room,** and at least one that only works because of that floor's rule. No two rooms have the same chain.
- **The room reacts:** solved things click, move, open or light up.
- **Guessing costs.** When the clue asks for one of several things, a wrong one costs 5 seconds, or trying them all would beat reading. The first empty hiding place on a floor's search is free. Something that isn't part of the current clue costs nothing.
- **Clever people may skip ahead.** A lock opens for the right answer, even if its clue hasn't turned up. Everything before it then counts as solved, and the notebook fills in. Something that is only put there by an earlier puzzle, like a key in a lamp, isn't there before.
- **The top line is short** and never says the floor's rule. Long clues go on the wall and in the notebook.
- **Every wall thing keeps its space:** each floor lists all of its spots, so a hidden safe, cat, page or panel never lands on a puzzle.
- **A solved step stays solved** after a hit. Losing the floor starts a new puzzle.
- **The notebook** keeps what each step told you, in order.
- Enemies, difficulty modes, perks, keepsakes and Floor 13's pairs stay as they are. Floors get more time where the longer chain needs it, measured with test players.
- One answer per puzzle, nothing that lies, and nothing told by color alone.

| Floor | The chain |
|---|---|
| Staff Only | **The laundry:** white and dark shirts, never three in a row. **The slots:** one sign is true, three rounds. **The levers:** four clocks to noon. **The route:** walk over every tile once. **The end of the shift:** set the big clock from four notes, two of them on walls on the way, and spell the socks without a twin, which hang through the first three rooms. The last two in either order. |
| Lost and Found | Dial your claim number at the counter. A riddle picks one of six chairs, with a key under it. The key fits a cabinet with drawers filed by letter. One of four blinking lamps is out of step, and has the logbook. Its facts put four things in order. A pin on the map picks a plant. A pair of pairs picks a picture, and behind it is what to count. Color, shape and stripes: find the card among sixty. |
| Motion Lights | The guard's starting hour is painted on the first room's wall, and only glows in the dark. A riddle names one of the guard's things on the wall, which says how long until the guard fell asleep. Then four switches, set by the glowing eyes above each one, that light the last note. It gives the hour on the right card. |
| Budget Cuts | A key hangs near the ceiling, for people of full size. It opens a tiny door in the baseboard, for small people, with part 1 of the sum and a riddle about what stands on a desk. Under that desk is part 2. The sum is the number on the card. |
| Wet Floor | Five valves, to turn in an order the clue names, like smallest water first. The mirror by the door fogs up, and shows a locker's number the wrong way around. In the locker is the riddle about what to sink. Sink all three, and get home. |
| Nobody Here | The poem hangs on the wall with three words missing. The first riddle is by the elevator. Each blank is a board with its words on it, and the right one brings the next riddle and points across the room. Then bring Nobody what the poem is about. |
| Copycat | By the elevator, where the copy never comes, four pictures and their copies. One was copied wrong. Then one side is always a riddle about two things that belong together, and the other is always two whose names are spelled alike: the same first letter, last letter or length. |
| The Long Hallway | The first guest's line is at the top. Behind each gate, something on the wall has the next guest's line: a telephone, a bell and a barometer. The first two each give a digit of a room number, and the last digit is how many legs one of the guests has. In the last room, the key with that number opens the case. |
| The Carnival | **The cups:** watch the ball while the cups trade places, twice. The third time a curtain hides them, and a sign says which places trade. **The strongman:** four weights only he can press, in any order. Stand so that one is between you. **The mime:** a gold mark for you and a white one for it, and a stall to hold it up. **The tents:** find the ticket. One sign is lying, three rounds. |
| Chess Club | Five portraits of the club's players, each saying who they beat. The champion is the one nobody beat. Behind that portrait is the first move. Each right square gives the next page. The last symbol is on one of the cups, and the key to the case is inside. |
| Perfectly Normal Office | The riddle about the key is at the top at once. Room 2: a riddle says whose portrait hides the first hour, the candle warms up the second on the cold page, and a riddle about the opposite wall leads to the third. All three hours are still needed for the clock. Room 3: one wall shelf at a time, each with its riddle once the one before is right, and one last question about all three, answered at the right shelf. |
| Dinner Theater | **The kitchen:** five things into five pots, from light to heavy. **The greenhouse:** colors hide between the words of a diary, with an example in bold on the other wall. Any order. **Backstage:** a rope for every pair. **The stage:** light every square. **Opening night:** dinner is spelled by the pots, as the menu shows, and the show by the letters where the lamps stood. |

49. (done) **The trail, and the four weakest rooms:** the shared pieces, then Upside Down, Lost and Found, Motion Lights and Budget Cuts.
50. (done) **Four more rooms:** Wet Floor, Nobody Here, Copycat and The Long Hallway.
51. (done) **The four big ones:** Department Store, Chess Club, Perfectly Normal Office and Quiet Please. The old clue hunt is deleted.
52. (done) **Every floor its own place:** the lobby's suitcases become keys on the wall, every floor gets its own decorations and its own sound, and one last pass over time, notes and signs.
53. (done) **Everything gets used, and room to think:** Zane's changes after playing.
    - The machine on the roof wants the three keepsakes the elevator's hatches never use. It asks for each with a riddle about the thing itself, so there is nothing to remember. (Zane's change: this replaces the clues in step 43 about which floor each came from.)
    - An open hatch keeps the three keepsakes it asked for. What is left on the shelf at the end is what the roof wants.
    - The flashlight and the screwdriver each uncover a shortcut on the machine: the first keepsake, and the number of turns. It can be solved without them.
    - Department Store and Nobody Here: solving a clue gives a 12 second break, and nobody hunts someone at the next wall puzzle for up to 25 seconds. Then they start again, so nowhere is safe forever. There is no break on the way home, and the enemies are as fast and clever as before.
54. (done) **Kinder where it was hard, livelier where it was dull:** Zane's answers, first part.
    - **Nobody:** while you look toward its footprints with nothing in the way, it charges straight at you, a bit faster. Otherwise it sneaks around to come up from behind. Meeting it halfway makes guessing quicker, so the clock there is 22 seconds shorter. (Zane's change: it used to circle even when seen.)
    - **Upside Down:** falling onto spikes was the hard part, so there is more warning and more safe floor. The spikes stay.
    - **Quiet Please:** less walking back and forth. Running on the rugs makes no noise, and the notebook keeps every back cover you have read.
    - **Easy:** no clock on the first two floors. Enemies stay.
    - **Every clue says where to go and what to do there.** All of them are read again, on every floor. Riddles stay riddles, but the place is plain.
    - No coat pockets anymore, and nothing lies in boxes on the ground.
55. (done) **Lost and Found, the long way around:** eight steps that end in the one right card. Things are hidden behind pictures, under lamps, under chairs, behind plants, on desks and in drawers. Most of those places are empty, and the clue always says which one. Checking an empty one costs nothing. Fewer puzzles that are only about adding.
56. (done) **The roof, the best escape room in the building:** no enemies and no clock. At least twelve steps, with many kinds of puzzles. The three keepsakes no hatch used are where it begins, asked for with riddles about the things themselves, and their floors and numbers matter in the steps after.
57. (done) **Floor 13's big puzzle, and the last guest:** one chain through the whole building with a trick from earlier floors at every keycard. Mannequins + Quiet Please is gone, and Copycat + Quiet Please takes its place. On some floors the last guest leaves a puzzle half finished. Finish all of them to meet them on the roof.
58. (done) **Fair rules everywhere:** from Zane's and Karis's notes. Losing on Normal sends you back a floor, floors get harder on the way up, guessing cards costs more every time, and everything to read is in one spot.
59. (done) **Solve it, don't guess it:** Upside Down without math, a harder last room in The Long Hallway, and new puzzles for Motion Lights and Budget Cuts that can be solved in a safe place.
60. (done) **Floors, second batch:** Nobody Here in small steps, a harder secret room and less time in Quiet Please, safe puzzles in the Department Store, a bigger Wet Floor with routes to plan, and calmer cards in Lost and Found.
61. (done) **Floor 9½ and the lobby:** harder puzzles for good solvers, with an example on the wall for the windows, clues to the name on the way, a way to quit at any time, and a better prize. The lobby teaches the whole game.
62. (done) **Possible room adds:** eight rooms for Zane to try before any of them joins the game: kitchen, theater, greenhouse, mail room, museum at night, laundry room, carnival and clock tower. They have their own door on the title screen, with a warning that it is not the real game, and nothing in them counts. They are puzzles like the ones on 9½, except the museum and the carnival, where the thing that hunts you is the puzzle. Zane says which to keep.

63. (done) **Three new floors out of Zane's favorites:** Zane played the eight possible rooms and picked. Dinner Theater replaces Quiet Please, The Carnival replaces the Department Store, and Staff Only replaces Upside Down. Each is four or five rooms in a row, with puzzles that need something from an earlier room. The page with possible rooms is gone, along with what Zane didn't like: the postcard code, the museum's tour, and last rooms that were all the same.
64. (done) **The best version of the game:** Zane asked for a look through everything, a list of what would make it better, and the changes worth making. The list is `BETTER-LIST.md`.
65. (done) **The Department Store is back:** Zane wanted the mannequins back, with small versions of the favorite puzzles in place of dressing dummies. No floor makes way for it. There are 13 floors before Floor 13 now, and each run leaves out one of the five hardest, so Floor 13 is still the 13th. Things in Dinner Theater's kitchen can be taken back out of the pots.

If unsure: clearer, kinder, and more to do.

## Maybe later
Ideas Zane likes, but not yet. Don't build these until Zane says so.
- **More floors:** 16 to 18 in all, so each run leaves some out.
- **Daily run:** everyone who plays that day gets the same floors in the same order.

Zane said no to: a line telling you what hit you, a best times page, hidden secrets, and a noise for each enemy.

## Tests for every step
- The game loads with no console errors.
- Every finished floor loads, can be completed, and cleans up after itself.
- The keycard is always reachable, including with every allowed stacked rule.
- The timer, hits and door closing behave correctly.
- The timer and the correct riddle lines stay visible for the whole floor.
- From step 4 on, 100 seeded runs never repeat a floor or put an extra rule on a floor.

## Done means
- A full run from floor 1 to the ending works on the live site.
- All 12 floors, Floor 13, stacked rules, perks and settings are in.
- Every floor's rule can be figured out from its riddle and what happens on the floor, with no instructions.
- No known bug can end or block a run.

## Not in this version
Multiplayer, endless mode, level builder, phone controls, online leaderboards. Don't add these, even if they seem easy.

## Kickoff decisions
Agreed after the plan above was written. Where the two differ, this section wins.

| Topic | Decision |
|---|---|
| Steps 1 to 3 | Built as three stacked pull requests without waiting for the live site. Zane merges them in order, then plays. |
| Keycard spot | Each floor has several hand-picked, tested spots. The seed picks one. |
| Looking at a mannequin | It freezes only if it is on screen and not hidden behind a wall or tall shelf. |
| Elevator ride | About 5 seconds between floors, with the timer stopped. |

### Defaults
Used unless Zane says otherwise.

- **Keycard pickup:** look at it up close and press E.
- **Doors closing:** stepping fully inside with the keycard finishes the floor. Without it, the doors stay open and the timer keeps running.
- **Elevator safety:** enemies never enter the elevator or block its doorway.
- **Leftover time:** does not carry over to the next floor.
- **Pausing:** stops the timer and everything on the floor. Losing mouse lock or switching tabs also pauses.
- **Safe start:** nothing can hit you for the first 4 seconds of a floor.
- **Losing never costs the run:** Zane asked for this. On Normal and Hard it costs one floor. On Easy you try the same floor again. The order of floors stays the same, but the keycard and furniture move. "Title" is how to start a new run.
- **The Carnival comes last:** it is always floor 11 or 12. (It used to be the Department Store, which Zane found far harder than the rest.)
- **Sneaking:** mannequins circle around out of sight and come from behind, so walking backward is no longer safe.
- **Sprinting:** you can't sprint backward.
- **Mannequin speed:** slower than sprinting and faster than walking. They wait 1.1 seconds after you look away. Both are tunable in the config file.
- **Seed:** `?seed=` in the address replays a run.
- **Step 2 test room:** a plain debug-only room, used to win, lose and get hit. It is not one of the 12 floors.
- **Browsers:** current Chrome first, then Edge, Firefox and Safari.

### How steps are run
- Autopilot covers steps 1 to 3, then stops until Zane plays and says go.
- Questions about steps 4 to 12 wait for that point, so the answers can use what playing teaches us.
- Checks on every pull request: type check, unit tests, build, and browser tests.
- Only Zane merges.

- Zane asked for the settings menu after step 3, so it moved up from step 12. What's left of it for later: gravity flips under reduced motion (step 5) and resetting the save (step 10).

## Done so far
- **Step 1, Setup:** project, checks, deployment and an empty room to walk around in.
- **Step 2, Elevator:** doors, timer, riddle, keycard, hits, winning, losing and the debug menu, tried out in a plain test room.
- **Step 3, Department Store:** seven mannequins, tall shelves to hide behind, five keycard spots. After Zane played it, the mannequins learned to sneak up from behind and there are eleven of them. They wait 1.1 seconds after you look away, so checking often is what keeps you safe.
- **Settings menu (from step 12):** change any key, look sensitivity, volume, riddle text size and reduced motion, saved in the browser.
- **Step 4, Run system:** seeded random order with no repeats, shorter times on later floors, and title, pause, game over and end screens. The Department Store is always one of the last two.
- **Step 5, Floors, batch 1:** Upside Down (gravity flips, spikes and a barrier you can only cross on the ceiling), Chess Club (eight pieces with real chess moves) and Perfectly Normal Office.
- **Step 6, Floors, batch 2:** Motion Lights (doors that only open when you stand still in the dark), Quiet Please (a noise meter and the Librarian), Wet Floor (two routes across, each good for one trip) and Copycat.
- **Step 7, Floors, batch 3:** Budget Cuts (you shrink, coffee helps, chairs roll at small people), The Long Hallway, Lost and Found (60 cards, one real) and Small Talk (coworkers who stop you to chat). All 12 regular floors now exist.
- **Step 8, Stacked rules:** Mannequins, Gravity Flip, Copycat and Bad Lights can be added to other floors, only as the table allows. After playing, Zane took them out of runs, so rules are only combined on Floor 13.
- **Step 9, Floor 13 and the ending:** a wrecked mix of the other floors with three keycards, one in each part. After playing it, Zane asked for pairs of rules, with a new pair after every keycard. Then a sunny lobby, and the front door.
- **Step 10, Perks and saving:** the six perks, unlocked by total floors cleared and saved in the browser. Your first win opens a second slot. Settings has a reset that asks first.
- **Step 11, Look, sound, signs and jokes:** carpets, wallpaper, floorboards and ceiling lamps drawn in code, with each floor's own accent color. Footsteps, landings, elevator music and a quiet hum. Posters on the walls, and new lines in the elevator and on the game over screen.
- **Step 12, Settings, balance and speed:** every floor was measured on every clock. Careful test players clear each one at least 85% of the time without added rules, except the Department Store, at about 70%. Slow computers get a softer picture on their own, so the game stays smooth.
- **Step 13, Creepy poses:** seven poses for the mannequins, like a broken neck, hands over the face and a head on backwards. They change only while you aren't looking, and one close behind you has its arms out.
- **Step 14, Gentle first floor:** a safe room before Floor 1 for new players. It teaches jumping, looking around, the keycard, the clock and getting back, using only signs. There's a Practice button on the title screen.
- **Step 15, Easy, Normal and Hard:** three buttons on the title and end screens, saved in the browser. Hard first added extra rules. Now it takes 10 seconds off every floor instead.
- **Step 16, A different ending:** from the second win on, the lobby comes back at night, with staff who move only when you look away, and a new end screen. The first win is the same as before.
- **Step 17, Riddle cards:** five floors now have a card on every stand, each under a picture, and a riddle that fits only one. A wrong card costs 5 seconds and makes you wait 3 before trying another. Good Eyes now lights up every card, so it can't give the answer away.
- **Step 18, The Long Hallway and Lost and Found:** the hallway has three stretches, each with its own picture, riddle and way of walking. Lost and Found scatters its 60 cards over 12 tables that move every visit, and three posters around the room each hold one riddle.
- **Step 19, Puzzles that use the floor's own rule:** paint that only shows in the dark, fine print only small people can read, books to pull in story order, and two buttons for you and your copy. Books and dials use the same key as keycards.
- **Step 20, The escape room:** Perfectly Normal Office is three locked rooms: count things for the dials, set a clock from three notes, then answer three riddles by pressing pictures. At least 240 seconds, and nothing to hurt you.
- **Step 21, Floor 13 riddles:** all 11 stands have a card and their own picture, and each of the three real keycards has a riddle. The one on screen is for the part of the building you're in. 150 seconds instead of 120.
- **Step 22, Objects, and a better escape room:** things to pick up and carry, shown on the screen. The office now needs a hidden key, a fuse, a warmed page and three things on the right shelves. Eight new objects, and a third riddle for each old one.
- **Step 23, Department Store:** three mannequins, three dummies to dress, five pieces of clothing and three signs that only work together. Ringing the bell opens the one case and sends the mannequins to wait on the way home, a little faster.
- **Step 24, Nobody Here:** replaces Small Talk. Three notes, six things to bring, and one invisible somebody who only wants one of them.
- **Step 25, Chess Club and Wet Floor:** one locked keycard each. Chess is three moves in a row between six symbols, with charts on the walls. Wet Floor is three pictures to sink out of eight, with a way home that is always there if you keep it.
- **Step 26, harder puzzles:** two numbers to turn and add in Upside Down, wrong answers split over the walls in Motion Lights, four books in Quiet Please, a sum in two parts in Budget Cuts, two pairs of buttons in Copycat, and 20 more riddles.
- **Step 27, Floor 13's padlock:** every visit has one pair where all the stands are locked, and a riddle says which tool opens them. 175 seconds instead of 150.
- **Step 28, A poem and rhymes:** Nobody Here is one poem with three missing words instead of three hints, and it moves a little slower so there is time to read. Lost and Found's posters are 24 rhyming verses that leave out the last word.
- **Step 29, Floor 13 stays the right way up:** the three pairs with Gravity Flip are gone. Eight are left, and a visit still gets four.
- **Step 30, The clue hunt:** eight kinds of furniture to search, a notebook on the screen, and hidden clues in Lost and Found and Nobody Here.
- **Step 31, Clues to find, part 2:** a shop window onto the street, two new things to search, and hidden clues in four more rooms.
- **Step 32, The library escape room:** nine stories with summaries, torn pages, lost things, three dials and a secret bookcase.
- **Step 33, Clues to find, part 3:** hidden clues in the last three rooms, and no more posters on the walls.
- **Step 34, A better look:** real furniture, soft shadows and brighter ceilings, with everything still made in code.
- **Step 35, The front desk:** hints for sale on every floor, from vague to plain.
- **Step 36, Useless information:** true notes that don't matter in seven rooms, and a notebook that no longer counts down.
- **Step 37, Copycat and Motion Lights:** four pictures a side with one riddle about two of them, and three lies to turn around.
- **Step 38, The Long Hallway, Wet Floor and Budget Cuts:** two guests on every gate, tiles that almost fit, and memos with numbers that don't count.
- **Step 39, Who runs this place:** a page from the last guest after every floor, and six portraits in the lobby.
- **Step 40, Pick up where you left off:** close the tab and the title offers "Continue", at the start of the floor you had reached, with the clock where it was. On the roof, what you solved stays solved.
- **Step 41, Another look at the graphics:** a real hotel lobby by day and night, boxes on the shop shelves, a paneled barrier, and marks where the pictures were sold.
- **Step 42, From the lobby to the roof:** a lobby with four puzzles to start in, and a rooftop, a balloon and the portraits at the end.
- **Step 43, The big lock:** a keepsake from every floor on shelves in the elevator, and a machine on the roof that wants four of them and the right number of turns.
- **Step 44, The elevator is a puzzle:** a keypad and three hatches on the elevator wall, opened with the numbers on the backs of your keepsakes. The elevator waits while you work.
- **Step 45, Tools you keep:** blank pages the flashlight can read and loose panels the screwdriver can open, on every floor from 4 up. Each gives some time back and a bit of the last guest's story.
- **Step 46, The floor between:** floor 9½, behind the last hatch: a broken mirror, a wall of windows, five beds and a letter. Each wall sinks when its room is solved, so it ends as one long room.
- **Step 47, More than one puzzle per room:** numbers to subtract, a darkness that writes backwards, pictures to spell, and a safe on every floor.
- **Step 48, The last guest:** better endings, a cat to find on every floor, and a count of everything found.
- **After Zane played:** hints are only sold on Easy, and "Reset save" is now "Reset whole game".
- **After Zane played again:** puzzles still lock the keycard up, but nobody has to find every note first. Anyone who works it out early can go ahead, on every floor. Writing on signs shrinks until all of it fits.
- **No red herrings:** every note is a clue, and everything written is true. Gone are the extra notes in eight rooms, the useless numbers and old memo in Budget Cuts, the lies in Motion Lights, the line in the lobby's paper that led nowhere, and the office's false alarm. Empty furniture still has its jokes.
- **After Zane's answers to 17 questions:**
  - Easy sells hints, Normal has none, and both let you try a lost floor again. Hard sends you back a floor, and hits cost double there.
  - 15 more seconds on every floor.
  - Motion Lights has a new puzzle: three notes about a sleepy guard add up to the time the lights went out. The backwards writing is gone, the lights stay on while you read, and eyes watch from the walls in the dark.
  - Nobody makes no sound, casts no shadow, is faster, and always circles around to come from behind.
  - The library is two puzzles instead of three, with shorter back covers.
  - Lost and Found has plain notes about things everybody knows, instead of rhymes. All 60 cards stay.
  - Chess Club's pages say how the piece moves, so nobody has to know chess.
  - Budget Cuts says to shrink, a corner of each memo shows, and the building has something to say about your height. So does The Long Hallway about your progress.
  - Floor 13 has 3 pairs of rules, and nothing new starts after the last keycard.
  - The lobby's keycard is always right beside the carpet, and its sign no longer sends anyone to the bell.
- **Step 49, The trail and the four weakest rooms:** the line at the top is now the clue for what to do right now, and solving it reveals the next. Pictures that swing aside, number dials, switches, a key under a lampshade and little doors with keyholes. Upside Down, Lost and Found, Motion Lights and Budget Cuts are new from start to finish, with nothing to search.
- **Step 50, Wet Floor, Nobody Here, Copycat and The Long Hallway:** pipes that steam up a mirror that remembers a locker, a poem that fills up word by word, paintings the copy got wrong, and a hallway where the telephone rings behind the first gate.
- **Step 51, Department Store, Chess Club, Perfectly Normal Office and Quiet Please:** sale signs, a till and a mirror before the window; portraits that say who they beat, and a prize cup; an office where every answer names the next thing on a wall; and torn pages that end under a reading lamp. No floor has anything to dig through anymore.
- **Step 52, Every floor its own place:** four keys on the lobby wall in place of the suitcases, a quiet tune for every floor, and decorations that belong there: pool flags, chandeliers, club banners, lost balloons, and a birthday party for Nobody.
- **Step 53, Everything gets used, and room to think:** the roof machine wants the keepsakes no hatch had a use for, asked for in riddles. The flashlight and screwdriver help there, too. In the Department Store and Nobody Here, whoever hunts you takes a break after every clue, and gives you a while at the next wall puzzle.
- **Step 54, Kinder where it was hard, livelier where it was dull:** Nobody charges once you see its footprints, Upside Down has more safe floor and it lights up before every flip, the library has rugs to run on and a notebook that remembers, Easy starts with two floors without a clock, and every clue now says where to go in plain words.
- **Step 55, Lost and Found, the long way around:** eight steps now: a claim number, the right chair, a drawer filed by letter, a lamp that can't keep time, a logbook to put in order, a map with a pin, a pair of pictures, and then the search for the one card. 27 places to look, 5 with something in them, and empty ones cost nothing.
- **Step 56, The roof, the best escape room in the building:** twelve locks and no clock: the machine and its three riddles, a telescope set by floor numbers, windows that are really switches, bells that teach a song, a pigeon with a letter, a compass, a sundial, a chart that turns pictures into letters, tiles to cross, scales, a word on the gate, and the crank.
- **Step 57, Floor 13's big puzzle, and the last guest:** chess players who boast, a mirror word on a drawer, things in their real sizes, footprints to a plant, the odd one out and the right chair, with a keycard after every two. Mannequins + Quiet Please became Copycat + Quiet Please. The last guest leaves four puzzles half done on the way up. Finish them all, and they wait on the roof with a nudge for every lock.
- **Step 58, Fair rules everywhere:** losing on Normal costs a floor, each third of a run has its own four floors, wrong cards cost 10, 20, then 30 seconds and more where people used to guess, mistakes in the office cost 15, and the riddle, the way and the notes share one corner.
- **Step 59, Solve it, don't guess it:** Upside Down has a code to turn over instead of sums, the last room of The Long Hallway asks riddles and has eight keys, Motion Lights has bulbs to light from two spots nothing can reach, and Budget Cuts asks for a picture while the chairs take a break.
- **Step 60, Floors, second batch:** Nobody's poem comes one short line at a time, the library's last lamps have to be worked out and there is less time, the store's staff wait while you ring up prices or stand at the bell, the pool is a third longer with four things to sink, and whatever you find floats up instead of twirling.
- **Step 61, Floor 9½ and the lobby:** the windows became lamps in straight lines, with one that is done across the room, the letter's pages hang in the rooms before the last, anyone can leave from anywhere, and the prize is a Master key that solves three parts of puzzles. Every third ride has nine lights to work on for extra time, and the lobby teaches the whole game in nine short lessons.
- **Step 62, Possible room adds:** eight rooms behind their own button on the title screen, for Zane only and never part of a run. Each is three rooms in a row, like 9½, with new logic puzzles: dishes, pipes, frogs, shirts, ropes, towers, liars, levers and more. In the museum an armor has to be walked over plates, and in the carnival a mime has to be walked onto its mark. To drop a room, delete its file in `src/possible`.
- **Step 63, Three new floors out of Zane's favorites:** Dinner Theater, The Carnival and Staff Only, with a new shell game, a strongman in place of the museum's armor, tents that look like tents, a real kitchen, colors shown in bold, a stage whose lamps point out letters, and socks and notes that hang through several rooms.
- **Step 64, The best version of the game:** every room on the new floors looks like its own place and pays 15 seconds, the elevator takes turns between lights and pipes, Floor 9½ has dishes or frogs in place of its lamps, Floor 13 warns about who lives there and never opens with the mannequins, the roof has a front desk on Easy, and directions, riddles and wrong guesses are fairer.
- **Step 65, The Department Store is back:** four small puzzles on the walls, and three mannequins that creep up while you work and back away when you stare. Each run leaves out one of the five hardest floors.
