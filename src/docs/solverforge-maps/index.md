---
title: "solverforge-maps"
linkTitle: "solverforge-maps"
icon: fa-solid fa-route
weight: 20
description: >
  Road-network loading, routing, travel-time matrices, and route geometry utilities for vehicle routing applications.
---

<%= render Ui::Callout.new do %>
This section tracks the published `solverforge-maps 2.5.0` crate.
`solverforge-cli` web scaffolds declare `solverforge-maps = "2.3.3"`, which
Cargo resolves to 2.5.0 in a new project.
<% end %>

`solverforge-maps` is SolverForge's Rust library for map-backed routing workflows. It is designed for vehicle routing and similar optimization problems where you need to turn geographic coordinates into travel times, same-path route distances, route geometries, and network diagnostics.

## What It Provides

- **OSM-backed road networks** fetched from an Overpass API server (the public
  `overpass-api.de` instance by default) with in-memory and file caching
- **Validated geographic primitives** such as `Coord` and `BoundingBox`
- **Car-legal road graphs**: motorway and trunk ramps are included,
  roundabouts and motorways are one-way, and roads closed to cars are left out
- **Routing on road graphs** for time- or distance-based objectives
- **Street names on every route**, merged into named runs with the distance
  driven on each
- **Access-aware snapping** that keeps itinerary stops off one-way fragments
  and closed stubs
- **Travel-time matrices** with same-path route distances for feeding VRP and dispatch solvers
- **Slowdowns for busy periods**: chosen road classes, anywhere or inside an
  area, take longer to drive, to measure travel at rush hour
- **Bicycle and foot networks**, each on its own ways, access and one-way
  rules, speed and cache
- **Route geometries** for frontend visualization and polyline transport
- **Connectivity diagnostics** for debugging unreachable pairs and bad map regions

## Installation

```toml
[dependencies]
solverforge-maps = "2"
tokio = { version = "1", features = ["full"] }
```

## Minimal Workflow

```rust
use solverforge_maps::{BoundingBox, Coord, NetworkConfig, RoadNetwork, RoutingResult};

#[tokio::main]
async fn main() -> RoutingResult<()> {
    let locations = vec![
        Coord::try_new(39.95, -75.16)?,
        Coord::try_new(39.96, -75.17)?,
        Coord::try_new(39.94, -75.15)?,
    ];

    let bbox = BoundingBox::from_coords(&locations).expand_for_routing(&locations);
    let config = NetworkConfig::default();
    let network = RoadNetwork::load_or_fetch(&bbox, &config, None).await?;

    let matrix = network.compute_matrix(&locations, None).await;
    let route = network.route(locations[0], locations[1])?;

    println!("{} locations", matrix.size());
    println!("Distance 0 -> 1: {:?} meters", matrix.distance_meters(0, 1));
    println!("Route duration: {} seconds", route.duration_seconds);
    Ok(())
}
```

`route()` snaps its start to a nearby node the route can leave and its end to a nearby node the route can reach. For frontend geometry that should stay anchored to the containing road segments, use `snap_to_edge` with `route_edge_snapped` instead.

## When To Use It

Use `solverforge-maps` when your optimization model needs **real road travel times** instead of crow-flies distance. Typical use cases include:

- vehicle routing and dispatch
- field-service scheduling
- technician assignment with travel
- territory planning and coverage analysis
- map-based optimization frontends that need route geometry

## Sections

- **[Getting Started](/docs/solverforge-maps/getting-started/)** — From coordinates to a computed matrix
- **Validated coordinates and routing boxes** — covered in [Getting Started](/docs/solverforge-maps/getting-started/) and [Routing & Matrices](/docs/solverforge-maps/routing/)
- **[Routing & Matrices](/docs/solverforge-maps/routing/)** — Routes, snapping, matrices, geometries, and objectives
- **[Caching & Operations](/docs/solverforge-maps/caching/)** — Cache management, progress updates, and diagnostics

## External References

- [GitHub repository](https://github.com/solverforge/solverforge-maps)
- [API documentation on docs.rs](https://docs.rs/solverforge-maps)

An invalid coordinate and an unreachable stop need different fixes. [Check input types and routing errors](/docs/solverforge-maps/types-and-errors/) before retrying a request.
