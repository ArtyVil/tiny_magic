# Handing it over

Read [DESIGN.md](DESIGN.md), then `docs/graphics.md` for the rules of the drawing code.

- **Everything is made in code.** No downloaded models, pictures or textures. Textures may be drawn by the game itself while it loads.
- **Light** is one change to how every lit surface answers the sun (`src/view/brush.ts`), so a new thing gets the look without doing anything.
- **Ink and bright edges** come from the depth of the finished picture (`src/view/picture.ts`). Never give a thing its own outline.
- **Colours** come from the table in DESIGN.md. Dark sides lean to blue-violet.
- **Clouds** are painted once into a texture; a place only picks colours, how many, and where.
- **Leaves** are cards that show several leaves each, lit as one round crown.
- The six lights, the ready-made programs and the limits on draws stay as they are.

**The first place to finish is the Rune Garden.** It should prove the sky, trees, grass, a house, rock and water at once, next to pictures 1 and 5, at under 11 ms.
