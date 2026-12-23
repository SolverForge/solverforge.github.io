---
title: Routing & Matrices
description: Compute routes, choose objectives, and build matrix data for optimization.
weight: 3
---

# Routing & Matrices

This page covers the methods most applications call after the network is loaded.

## Route a Single Pair

```rust
let route = network.route(locations[0], locations[1])?;

println!("Duration: {} seconds", route.duration_seconds);
println!("Geometry points: {}", route.geometry.len());
```

This is the simplest path from validated coordinates to a route result.

`route()` snaps its start to a nearby graph node the route can leave and its end to a nearby node the route can reach. Among the candidates that allow that direction, it prefers the node on the largest connected part of the network, and the plain nearest node wins ties. That is usually fine for travel-time estimation, but it can shift the visible start or end of the geometry to a nearby intersection.

## Read the Streets Along a Route

Every `RouteResult` carries `streets`, the named streets in driving order with
the meters driven on each:

```rust
let route = network.route(locations[0], locations[1])?;

for street in &route.streets {
    println!("{}: {:.0} m", street.name, street.distance_m);
}
```

Consecutive edges on the same street merge into one `StreetRun`. Unnamed road
pieces are left out, and partial first and last edges count only the distance
actually driven, so the runs read as turn-by-turn directions without a second
geocoding provider. `network.edges_with_names_iter()` exposes the same names on
the raw graph edges.

## Preserve Road-Segment Endpoints

When you need the rendered geometry to begin and end on the containing road segments, use edge snapping instead of node snapping.

```rust
let from = network.snap_to_edge(locations[0])?;
let to = network.snap_to_edge(locations[1])?;
let route = network.route_edge_snapped(&from, &to)?;
```

This is the better choice for map previews, route-detail UIs, and stop-level visualizations.

## Choose a Routing Objective

The crate exposes an `Objective` type for routing decisions. In practice, most optimization workflows choose between:

- **time-oriented routing** for dispatch and service scheduling
- **distance-oriented routing** for mileage comparisons and diagnostics

When your solver minimizes time windows, lateness, or shift utilization, time-based routing is usually the right default.

```rust
use solverforge_maps::Objective;

let route = network.route_with(locations[0], locations[1], Objective::Distance)?;
```

`route_with()` chooses the nearest nodes. `route()` accounts for the direction
of access: a stop on the other side of a divided road can need a different
entry or exit. For several stops, use `compute_matrix_with_access` when that
distinction matters. `compute_matrix` uses the nearest nodes.

## Compute a Travel-Time Matrix

```rust
let matrix = network.compute_matrix(&locations, None).await;
println!("Locations: {}", matrix.size());
```

The matrix is the most common output for optimization systems because it lets the solver compare every stop against every other stop using realistic road travel instead of straight-line distance.

`compute_matrix` snaps every location to its exact nearest graph node.

### Snap by Itinerary Role

A location whose nearest node sits on a one-way fragment, or on a closed stub
such as a parking loop, can make every ordering infeasible: the route can reach
that node but never leave it, or the reverse. `compute_matrix_with_access`
takes one `SnapAccess` per location and snaps each to a nearby node it can
traverse in the required direction:

```rust
use solverforge_maps::SnapAccess;

let access = vec![SnapAccess::Outgoing, SnapAccess::Both, SnapAccess::Incoming];
let matrix = network.compute_matrix_with_access(&locations, &access, None).await;
```

- `SnapAccess::Both` for stops a route arrives at and leaves, including the
  depot of a round trip
- `SnapAccess::Outgoing` for a start the route only leaves
- `SnapAccess::Incoming` for an end the route only reaches

Among the candidates that allow the direction, snapping prefers the one on the
largest connected part of the network, and the plain nearest node wins ties.
When no candidate allows the direction, the plain nearest node is kept.
`network.snap_road_index_with_access(coord, access)` exposes the same snapping
for a single coordinate.

### Travel Times and Same-Path Distances

`TravelTimeMatrix` stores two aligned row-major matrices:

- `matrix.get(from, to)` returns travel time in seconds
- `matrix.distance_meters(from, to)` returns meters along the same fastest-time
  path
- `matrix.row(from)` returns the full travel-time row
- `matrix.row_distances(from)` returns the full same-path distance row
- `matrix.as_slice()` exposes the flat travel-time data
- `matrix.distances_as_slice()` exposes the flat distance data

```rust
let time_seconds = matrix.get(0, 1);
let distance_meters = matrix.distance_meters(0, 1);
let all_times_from_depot = matrix.row(0);
let all_distances_from_depot = matrix.row_distances(0);
```

Distances follow the path chosen by the time objective in `compute_matrix`.
That means distance data is suitable for reporting, diagnostics, and secondary
cost displays without recomputing every pair as a separate route. If a pair is
unreachable, both matrices use `UNREACHABLE`. If the indices are outside the
matrix bounds, the accessors return `None`.

## Measure Travel at Busy Times

OpenStreetMap carries no traffic, so a busy period is described as roads that
take longer to drive. `slowed()` returns the same network with each edge's
travel time multiplied by the factors of the slowdowns that apply to it, and
every matrix or route computed on it measures travel during that period:

```rust
use solverforge_maps::{BoundingBox, RoadClass, SnapAccess, Slowdown};

let streets = Slowdown::new(1.6)
    .expect("a factor above zero")
    .roads([RoadClass::Primary, RoadClass::Secondary, RoadClass::Residential]);
let centre = Slowdown::new(1.3)
    .expect("a factor above zero")
    .roads([RoadClass::Trunk])
    .area(BoundingBox::new(45.04, 7.63, 45.10, 7.72));

let rush = network.slowed(&[streets, centre]);
let access = vec![SnapAccess::Both; locations.len()];
let morning = rush.compute_matrix_with_access(&locations, &access, None).await;
```

- A slowdown applies to the road classes it lists, or to every road when it
  lists none; with an area, only to edges whose midpoint lies inside it.
- Slowdowns that overlap multiply. A factor must be a finite number above
  zero (`SlowdownError` otherwise); a factor below 1 makes roads faster.
- Nodes, distances and connectivity stay the same: places snap to the same
  roads and every pair stays reachable, while the fastest path and its time
  may change.

Each edge's `RoadClass` comes from its `highway` tag; links take the class of
the road they serve, and any other tag is `RoadClass::Other`.
`RoadClass::parse("living_street")` and `as_str()` convert to and from
configuration names.

## Travel by Bicycle or on Foot

`load_or_fetch` loads the network a car drives. `load_or_fetch_for` loads the
same area for a `TravelMode`, and every matrix or route computed on it
measures travel in that mode:

```rust
use solverforge_maps::{RoadNetwork, TravelMode};

let bikes = RoadNetwork::load_or_fetch_for(&bbox, &config, TravelMode::Bicycle, None).await?;
let walk = RoadNetwork::load_or_fetch_for(&bbox, &config, TravelMode::Foot, None).await?;
let by_bike = bikes.compute_matrix(&locations, None).await;
let on_foot = walk.compute_matrix(&locations, None).await;
```

| Mode | Ways | One-way streets | Speed |
| ---- | ---- | --------------- | ----- |
| `Car` | `NetworkConfig::highway_types`, open to cars | followed | `SpeedProfile` |
| `Bicycle` | streets, tracks, paths and cycleways; footways and pedestrian streets where `bicycle` allows it | followed, unless `oneway:bicycle=no` | 15 km/h |
| `Foot` | every street and path but motorways and trunk roads, steps included | ignored | 5 km/h |

A bicycle is shut out by `bicycle`, `vehicle` or `access` tags, a walker by
`foot` or `access`. Each mode is cached on its own, so loading a bicycle
network never replaces the car's.

## Geometry for Frontend Visualization

`RouteResult` includes geometry that can be rendered directly on a web map. For compact transmission, `solverforge-maps` also exposes Google polyline helpers.

```rust
use solverforge_maps::{decode_polyline, encode_polyline};

let encoded = encode_polyline(&route.geometry);
let decoded = decode_polyline(&encoded);
```

This is a good fit when your architecture computes routes in Rust but renders them in a browser or mobile client.

## Connectivity Diagnostics

A routing failure does not always mean the input is invalid. It may mean the graph is fragmented.

```rust
let components = network.strongly_connected_components();
let largest_fraction = network.largest_component_fraction();
```

These metrics are useful when evaluating a new operating area or diagnosing a matrix with many unreachable pairs.

## Practical Advice

- Use matrices when your solver will evaluate many alternative stop orders.
- Use matrix distance accessors when you need mileage for the same fastest-time
  paths the solver is scoring.
- Use single-route calls when you need a detailed geometry or debugging trace.
- Expand your bounding box if you see unexpected routing failures at the edges of a region.
- Inspect graph connectivity before assuming the optimization layer is at fault.
