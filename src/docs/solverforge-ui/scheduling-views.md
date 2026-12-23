---
title: Scheduling Views
description: >
  Build the canonical dense timeline, low-level rail primitives, and split-pane
  Gantt views with the shipped solverforge-ui APIs.
weight: 3
---

# Scheduling Views

`solverforge-ui` ships one canonical dense scheduling surface and one
complementary chart-first surface:

- **Timeline** for compact, lane-by-lane operator workflows with overview
  clustering, inline expand/collapse, exact interval geometry, and packed
  detailed lanes
- **Gantt** for dense, timeline-first planning and diagnostics

## Timeline API

The shipped dense timeline surface is built around:

- `SF.rail.createTimeline(config)` →
  `{el, setModel, setViewport, expandCluster, destroy}`

Use this as the default scheduling surface when you need sticky time headers,
sticky lane labels, synchronized scrolling, overview clustering, or packed
detailed inspection. Detailed timeline blocks keep their exact interval width;
the timeline adds no minimum-width inflation.

### Timeline Model Contract

`SF.rail.createTimeline(...)` expects a normalized integer-minute model. All
time coordinates are absolute minutes:

- `model.axis.startMinute` and `model.axis.endMinute`
- `model.axis.initialViewport.startMinute` and `endMinute`
- `model.axis.days[].startMinute` and `endMinute`
- `model.axis.ticks[].minute`
- `model.lanes[].items[].startMinute` and `endMinute`
- overlay `startMinute` and `endMinute` when an overlay is time-positioned

Day entries may also carry `label`, `subLabel` or `meta`, and `isWeekend`. Tick
entries may be numbers or `{ minute, label? }` objects. Timeline tones are
`emerald`, `blue`, `amber`, `rose`, `violet`, `cyan`, `red`, and `slate`; a raw
CSS colour or a `{ background, border, overlay, text }` object is also accepted.

Use application code to convert dates, shifts, and route windows into these
integer-minute coordinates before calling `createTimeline(...)`.

For stable expansion, give overlapping items in the same lane a shared `clusterId`. `expandCluster(laneId, clusterId)` must identify just one group. Reusing the ID for disjoint groups in that lane is ambiguous and rejected.

Use lane `badges` for short labels such as the shift type. `labelWidth` defaults to 280 px. It is a preference: at body widths of 500 px or more, the label column shrinks as needed to leave at least 320 px for the schedule.

### Timeline Example

```js
var timeline = SF.rail.createTimeline({
  title: "Scheduling timeline",
  labelWidth: 280,
  zoomPresets: ["1w", "2w", "4w", "reset"],
  model: {
    axis: {
      startMinute: 0,
      endMinute: 28 * 1440,
      days: buildDays(28),
      ticks: buildSixHourTicks(28),
      initialViewport: { startMinute: 0, endMinute: 14 * 1440 },
    },
    lanes: [
      {
        id: "ward-east",
        label: "By location · Ward East",
        mode: "overview",
        items: [
          {
            id: "east-rush",
            clusterId: "east-rush",
            startMinute: 360,
            endMinute: 1080,
            label: "Monday intake surge",
            tone: "blue",
            summary: {
              primaryLabel: "Monday intake surge",
              secondaryLabel: "ER intake · trauma hold · overflow beds",
              count: 24,
              openCount: 3,
              toneSegments: [
                { tone: "blue", count: 15 },
                { tone: "amber", count: 6 },
                { tone: "rose", count: 3 },
              ],
            },
            detailItems: [
              {
                id: "east-1",
                startMinute: 360,
                endMinute: 840,
                label: "ER intake",
                tone: "blue",
              },
              {
                id: "east-2",
                startMinute: 420,
                endMinute: 960,
                label: "Trauma hold",
                tone: "amber",
              },
              {
                id: "east-3",
                startMinute: 480,
                endMinute: 1080,
                label: "Overflow beds",
                tone: "rose",
              },
            ],
          },
        ],
      },
      {
        id: "employee-ada",
        label: "By employee · Ada",
        mode: "detailed",
        items: [
          {
            id: "ada-1",
            startMinute: 2 * 1440 + 360,
            endMinute: 2 * 1440 + 840,
            label: "Primary shift",
            tone: "amber",
          },
          {
            id: "ada-2",
            startMinute: 2 * 1440 + 660,
            endMinute: 2 * 1440 + 1020,
            label: "Handoff overlap",
            tone: "amber",
          },
        ],
      },
    ],
  },
});

container.appendChild(timeline.el);
timeline.expandCluster("ward-east", "east-rush");
```

Overview summaries are additive per field. If a summary item overrides aggregate
`count` beyond the concrete items the library can inspect, provide
`summary.openCount` and `summary.toneSegments` explicitly if you want those
aggregate signals rendered.

### Detailed Geometry and Viewport Rules

The timeline contract for solved schedules:

- `zoomPresets` defaults to `["1w", "2w", "4w", "reset"]`; pass `[]` to omit
  zoom controls for fixed-horizon app surfaces
- detailed blocks render exact interval geometry with no timeline-specific
  minimum width inflation
- adjacent detailed intervals, such as `[60, 120]` and `[120, 180]`, stay
  disjoint on one track
- true detailed interval overlaps are packed onto separate track rows
- the body viewport owns vertical scrolling for dense solved schedules, while
  horizontal scroll and drag-pan stay synchronized with the sticky header
- timelines created or updated before DOM attachment resynchronize layout after
  mount so label compaction and content width use real viewport dimensions

## Low-level Rail Primitives

Unlike detailed timeline intervals, `SF.rail.addBlock()` keeps a 0.5% minimum width so a short job stays visible. Set `minWidthPct: 0` to draw exact durations. Resource `badges` accept strings or `{ label, style }` objects. Choose `heat` for blue through amber to red, `load` for emerald through amber to red, or `emerald` for a solid gauge.

The original rail helpers remain shipped for custom primitive compositions:

- `SF.rail.createHeader(config)` → `HTMLElement`
- `SF.rail.createCard(config)` →
  `{el, rail, addBlock, clearBlocks, setSolving, setUnassigned}`
- `SF.rail.addBlock(rail, config)` → `HTMLElement`
- `SF.rail.addChangeover(rail, config)` → `HTMLElement`
- `SF.rail.createHeatmap(config)` → `HTMLElement | null`
- `SF.rail.createUnassignedRail(tasks, onTaskClick)` → `HTMLElement`

Use these when you need bespoke resource-card layouts rather than the canonical
dense timeline surface.

## Gantt API

`SF.gantt.create(config)` returns:

- `el`, `mount`, `setTasks`, `refresh`, `changeViewMode`, `highlightTask`,
  `getChart`, `destroy`

### Gantt Example

The Gantt view renders with Frappe Gantt inside a Split.js pane, so load both
vendor scripts after `sf.js`, and give the mount target a height before
calling `mount()`:

```html
<link rel="stylesheet" href="/sf/sf.css" />
<link rel="stylesheet" href="/sf/vendor/frappe-gantt/frappe-gantt.min.css" />
<script src="/sf/sf.js"></script>
<script src="/sf/vendor/frappe-gantt/frappe-gantt.min.js"></script>
<script src="/sf/vendor/split/split.min.js"></script>

<div id="my-container" style="height: 480px"></div>
```

Then create, mount, and fill the chart:

```js
var gantt = SF.gantt.create({
  gridTitle: "Tasks",
  chartTitle: "Schedule",
  viewMode: "Quarter Day",
  splitSizes: [40, 60],
  columns: [
    { key: "name", label: "Task", sortable: true },
    { key: "start", label: "Start", sortable: true },
    { key: "end", label: "End", sortable: true },
  ],
  onTaskClick: function (task) {
    console.log("clicked", task.id);
  },
  onDateChange: function (task, start, end) {
    console.log("moved", task.id, start, end);
  },
});

gantt.mount("my-container");

gantt.setTasks([
  {
    id: "task-1",
    name: "Design review",
    start: "2026-03-15 09:00",
    end: "2026-03-15 10:30",
    priority: 1,
    projectIndex: 0,
    pinned: true,
    custom_class: "project-color-0 priority-1",
    dependencies: "",
  },
]);

gantt.changeViewMode("Day");
gantt.highlightTask("task-1");
```

View modes include `Quarter Day`, `Half Day`, `Day`, `Week`, and `Month`.
Sortable headers are opt-in per column.

`mount(target)` accepts an element or element id, and the target must already
have non-zero layout dimensions. Tasks may be supplied before or after mount;
`setTasks()` rebuilds both panes. `refresh()` refreshes an existing Frappe
chart, and `destroy()` removes the wrapper and releases Split.js and resize
observers. The built-in popup escapes task strings. Use `unsafePopupHtml` only
for trusted HTML; column renderers may return text, a DOM node, or the
documented `{ unsafeHtml }` value.

## Choosing Timeline, Rail, or Gantt

Use **timeline** when operators need overview clustering, inline detail
inspection, exact interval geometry, synchronized time navigation, and dense
lane scanning.

Use the **low-level rail primitives** when you are composing custom resource
cards, gauges, and changeover-aware lanes by hand.

Use **Gantt** when analysts need sortable task grids, dependency arrows, and
high-density timeline review.
