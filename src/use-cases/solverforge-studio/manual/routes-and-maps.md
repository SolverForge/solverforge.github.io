---
layout: studio_manual
title: "Routes and maps"
description: "Check a route before going offline, keep the roads you need and clear space."
---

Field service and pick-up and delivery plans are drawn on a real map. Open *Milan,
two days* under **Datasets**, solve it and press **Inspect plan**.

![Delivery routes through Milan in the Schematic style](/images/use-cases/studio-manual/routes.webp)

Each stop takes its vehicle’s color. Choose a day, then pick one route from the list to see it alone. **Fit all** brings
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

Studio measures travel along OpenStreetMap roads, at each road’s own speed. When
downloads are allowed, measuring a route can fetch missing roads automatically.
The Milan demo uses a prepared download of 15.4 MiB. For other areas Studio can
ask the public Overpass service, which can be busy. If it fails, wait and try again.

If your dataset brings its own travel times, Studio solves with those and needs
roads only to draw the lines.

## Working offline

Before leaving for Milan, check that you can draw the route without a connection.
A saved travel-time matrix can be enough to solve even when the roads are missing.

1. Open **Maps** from the route, or choose **Settings** → **Network** → **Manage maps**.
2. Find the dataset and choose **Check offline**. Studio tries to measure the trip
   using only the roads on your computer. **Show map** draws the stored roads.
3. If roads are missing, turn off **Offline** and allow **OpenStreetMap roads** in
   **Network**. Choose **Download**, or **Repair** for a damaged copy. Run the check
   again. You can turn **Offline** back on once the check passes.
4. Choose **Keep offline** for each travel mode you need. Keeping the car network
   doesn’t protect the bike network.

Street pictures are separate from roads. If the **Original** map looks empty, press
**Load visible tiles**. Studio then asks OpenStreetMap for the
part of the map on your screen, which sends them the area you are looking at.

## Free space without losing a route

Open **Settings** → **Data**. Two datasets can share one road file. Studio counts it
once, and the space it occupies after unpacking can exceed the download size.

To keep Milan and remove Turin, find Turin’s travel mode and choose **Remove…**.
If you protected it, choose **Unpin** first. Review the affected datasets and the
space you’ll recover before choosing **Confirm removal**. Saved plans and travel
times stay in place. To remove just the street pictures, choose **Clear tiles…**.

For a larger cleanup, set **Storage limit (MiB)** and choose **Review cleanup…**.
Studio proposes the oldest unpinned files first and waits for confirmation.
Protected files can leave you above the target. Zero means no limit.

## When a line stops

**Unreachable** means no road joins the two points. Check the coordinates: a swapped
latitude and longitude is the usual reason. **Geometry unavailable** means Studio lacks
the road data to draw that leg.
