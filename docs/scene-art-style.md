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
- Keep detail modest: aim for 20–60 shapes per scene, well under the 2 MB budget.
- Japanese labels live in HTML (vocab cards), never in the SVG.
- Decorative elements have no `id`; interactive elements follow the rule below.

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
