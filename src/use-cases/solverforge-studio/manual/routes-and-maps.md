---
layout: studio_manual
title: "Routes and maps"
description: "Real roads, four map styles, and what needs a download."
---

Field service and pick-up and delivery plans are drawn on a real map. Open *Milan,
two days* under **Datasets**, solve it and press **Inspect plan**.

![Delivery routes through Milan in the Schematic style](/images/use-cases/studio-manual/routes.webp)

Choose a day, then pick one route from the list to see it alone. **Fit all** brings
everything back into view. **Timeline** shows the same day as hours instead of
streets, and **Map** returns.

## Map styles

Press M, or use the style menu.

- **Original** shows the streets.
- **Schematic** hides them and leaves stops and lines.
- **Mono** draws the routes in green.
- **Synthwave** adds a grid. It is decoration, so measure with the scale below the map.

The style never changes the plan.

## Where travel times come from

Studio measures travel along OpenStreetMap roads, at each road's own speed. The
first time you use an area it downloads the roads and keeps them. The Milan demo
downloads one prepared file of 16 MB. For other areas Studio asks the public
Overpass service, which can be busy. If it fails, wait and try again.

If your dataset brings its own travel times, Studio solves with those and needs
roads only to draw the lines.

## Working offline

Areas you already have keep working. For a new area Studio says that road downloads
are off, and **Open network settings** takes you to the switch. Turn off **Offline**, allow
**OpenStreetMap roads**, solve once, and turn them back if you like.

Street pictures are separate from roads. If the **Original** map looks empty, press
**Load visible tiles**. Studio then asks OpenStreetMap for the
part of the map on your screen, which sends them the area you are looking at.

## When a line stops

**Unreachable** means no road joins the two points. Check the coordinates: a swapped
latitude and longitude is the usual reason. **Geometry unavailable** means Studio lacks
the road data to draw that leg.
