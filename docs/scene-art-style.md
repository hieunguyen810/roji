# Scene art style (SVG)

Places backgrounds are self-contained SVG files at `apps/web/public/scenes/<id>-bg.svg`.
The style is **simple flat vector**: readable shapes, limited palette, no gradients,
no text baked into the artwork.

## Canvas

- `viewBox="0 0 960 540"`, `width="960"`, `height="540"` (16:9).
- Always include an `xmlns` attribute; the file is loaded through `<img src=...>`.
- Keep files self-contained: no external `<use href>` or font references —
  browsers block external resources inside SVG loaded as an image.

## Palette

Reuse the app's paper/ink palette so scenes feel like part of Roji.

| Role | Colour |
|---|---|
| Ink / outlines | `#2b2320` |
| Paper / highlights | `#fff8ee` |
| Sky | `#cfe3ef` |
| Far buildings / walls | `#d8d2c8` |
| Near walls / pavement | `#b9b2a6` |
| Wood | `#c08a5e` |
| Vegetation | `#4f8a5b` |
| Water | `#6fa8c7` |
| Brand indigo | `#4f46e5` |
| Warm accent (food, signs) | `#efc04a` |
| Alert accent | `#d1495b` |

## Drawing rules

- Flat fills, no gradients or filters; 2 px ink outlines (`stroke-linejoin: round`).
- Straight-on 2D perspective — no isometric projection, no 3D cues.
- Keep detail modest: aim for 70–160 shapes per scene (well under the 2 MB
  budget), with clear silhouettes rather than dense linework.
- Japanese labels live in HTML (vocab cards), never in the SVG.
- Decorative elements have no `id`; interactive elements follow the rule below.

## Quality bar

A scene should read as a *place*, not a row of icons. Work back-to-front in
layers and give every layer a job:

1. **Backdrop** — sky or wall, plus one band of depth (distant skyline, trees,
   shelving, ceiling). A few low-contrast details make it feel inhabited.
2. **Architecture / furniture** — the large shapes that establish the room or
   street: floor, counters, windows, doors, tables.
3. **Interactive objects** — each one must clearly depict the `vocab.word` for
   its id, with a readable silhouette and at least one small detail (panel,
   handle, highlight, cast shadow). Clothing, signs and props get a second
   colour so they don't dissolve into the background.
4. **Foreground accents** — a couple of unlabelled details (a fallen leaf, a
   floor seam, a small plant) to tie the composition together.

Consistency rules that matter more than ornament:

- Light comes from the upper left. Use flat tints of the palette colours for
  highlights and shadows — never gradients, opacity filters or blur.
- Shadows are small, solid shapes offset down-right (e.g. a darker ellipse under
  a table or a narrow strip beside a wall), not fuzzy glows.
- Reuse the palette's tints rather than inventing new hues: warm wood
  (`#c08a5e` / `#9c6a42` / `#dcaa7f`), cool water (`#6fa8c7` / `#4d87a6`),
  foliage (`#4f8a5b` / `#3d6e48` / `#77a482`), neutral grey
  (`#8f8a80` / `#6e6a62`), paper (`#fff8ee`).
- Give every interactive object breathing room: compact `data-bbox` values that
  wrap the object, and keep shapes out of the green exit strips along the canvas
  edges (see the scene's `connections[].bbox`).
- Draw groups in back-to-front order so overlaps look intentional; a large
  object must not swallow a smaller interactive one.
- Silhouettes over detail: a learner should recognise the object at thumbnail
  size. Fine linework is for texture, not for the main read.
- Detail pass for realism: interactive objects carry their real functional
  details (coin slots, signal visors, shelf price rails, pantographs, card
  readers, hinges) and sit on the floor/shelf line of their depth plane with a
  flat contact shadow. Products rest *on* shelf boards, never through them;
  freestanding objects reach the floor, never float. Realism comes from
  proportion, placement and detail — still flat tints, no gradients.

## Interactive groups

Every clickable object must be a group whose `id` equals the object id in the
scene JSON, with an explicit `data-bbox="x,y,w,h"` in the scene's coordinate space:

```svg
<g id="bicycle" data-bbox="150,290,600,205">
  <!-- shapes drawn inside this box -->
</g>
```

`scripts/sync_scene_bboxes.py` copies these values into `objects[].bbox`, and
`scripts/validate_scenes.py` checks that the two never drift apart. The SVG is
the single source of truth for geometry — do not hand-edit bboxes in scene JSON.

Draw groups in back-to-front order so overlapping objects look right; the DOM
hotspot buttons are separate and remain above the image.
