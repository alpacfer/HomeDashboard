# What people in the street think and say

About every two minutes somebody the camera is with thinks of something, or has a short
talk with whoever they are out with or have stopped for. The words come up one by one: in a
cloud for a thought, in a box with a tail for what is said. When the camera has their eyes, their
own words are low in the picture, and those of whoever they talk to are under that person's chin.
Nobody else in the street has a bubble.

## To add a line

Open a file in `lib/street/talk/lines/` and type it in. Nothing else has to change.

| File | Holds | One entry is |
| --- | --- | --- |
| `world.ts`, `life.ts`, `things.ts` | thoughts for any time | one row |
| `moments.ts` | thoughts for when something is going on: at a red light, in the rain, on a bench, after a knock | one row, under its moment |
| `dialogs.ts` | what two who know each other say | a row for each turn, then an empty row |
| `company.ts` | the same for two who have never met, and for a child and a grown-up (the child begins); and what one thinks after having talked to a stranger | as above |

- `*word*` gives a word a colour. One in a line is enough, and most have none.
- Lowercase only, with the digits and `. , ! ? : - '`. No quotation marks.
- At most four rows of about 22 letters. `npm test -- street-talk` says so if a line is too long,
  has a letter that cannot be written, or is there twice.

## How they sound

Calm, short and very sure of itself. Huge things are said as if they were small, and small things
as if somebody had looked into them. Then a full stop.

- **Weird, not dumb.** The thought is true, or nearly, and seen from an odd side: *light left the
  sun eight minutes ago and landed on a bin.* Nobody is stupid, and nobody is laughed at.
- **No joke is explained**, and nobody notices that they said something odd. The other one answers
  as if it were an ordinary question.
- **Full stops do the work.** Two short sentences are better than one with a comma.
- **All of it is our own.** No quotes, no lyrics, no jokes that go round.
- A child has not been here for long. Somebody old has been here for all of it.

## When, and by whom

`lib/street/talk/voices.ts` decides. From the end of one thing it is quiet for 75 to 115 seconds
(`QUIET`). Then only two who talk are waited for, and the camera goes looking for them
(`lib/street/camera/chats.ts`). After another 25 seconds (`THINKS`) whoever it is with thinks of
something. To have more or less of it, change those two.

- **Nobody begins before the camera has settled on them**, with their face in the picture: `ready`
  on a frame says so (`Framing`, `lib/street/camera/director.ts`).
- **What has been begun is heard to the end.** The camera stays until the last word has been up long
  enough to be read, whatever else goes on, and the bubble as a whole stays inside the picture
  (`lib/street/talk/place.ts`). `npm run street:take` counts the lines that were not.
- Nobody further than about 21 metres away says anything: they would be smaller than their words.
- A pile of lines is gone through before any comes again (`lib/street/talk/decks.ts`).
- Two who have stopped stay until the last word (`Scene.talk`), move their hands when it is their
  turn, and wave. The camera stays for it too.
- It has dice of its own, so what is said does not change where anybody goes. That two of them
  stay longer does.
- With reduced motion there is none of it.

## To see it

```sh
npm run street:film -- --talk --often --seconds 120   # everything that is said, and a picture of each
npm run street:film -- --talk --every 0               # how often it really comes, as a list
```
