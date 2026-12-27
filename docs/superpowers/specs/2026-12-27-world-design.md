# World

Every drawing or page you finish leaves something behind that you can see.

## What it does

- `/world` shows a planet under the night sky of the quotes page: the same moving stars, arches pattern and
  ragged ground, with the wizard on top. It turns by dragging, with the arrow keys or with two buttons, and
  stops at the nearest plot.
- The planet has 12 plots. A plot is empty or has a fence, which works as a folder with a name. Fences can be
  added, renamed and deleted.
- Each picture is a sheep in its fence, with its day and an optional note. Sheep are as strange as the wizard
  (big noses, yellow eyes) and no two look quite the same, but one always looks the same.
- Clicking a sheep opens its picture. Clicking the picture opens it closer, and once more zooms in.
- Deleting a sheep or a fence asks first.
- Adding a picture doesn't change tasks or what is blocked.

## Approaches

1. **Flat drawing in SVG (chosen).** It looks like the rest of Astro and needs no library.
2. 3D with a library: heavier on the phone and further from the drawings Astro has.
3. A flat world that only scrolls: simplest, but it doesn't turn.

## Pictures without paying

Firebase Storage needs billing, so pictures go in Firestore, whose free plan holds 1 GB for all users together.

- The browser makes each one smaller first: up to 1600 pixels and 250 KB. That also removes the place where a
  photo was taken. The rules refuse more than 300,000 bytes.
- An account holds 500 pictures. Their ids are the numbers 0 to 499, so the rules can keep that limit, and
  a picture can't be replaced, only deleted. Fences are 0 to 11 in the same way, which is also their plot.
- `sheep/{n}` has the fence, note, day and time. `pictures/{n}` has only the bytes and is read when its sheep
  is opened, so showing the planet stays light.

The code is in `shared/src/world.ts`, which only the web app loads. Changing it doesn't submit the extension.

## Later

Visiting the planet of someone else, always a random one. Until then everything is private. It needs a choice of
which fences visitors see, and a way to report pictures.
