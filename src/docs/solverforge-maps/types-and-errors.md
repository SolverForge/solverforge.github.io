---
title: "Map types and errors"
description: "Validate coordinates before loading a network. Separate input errors from a missing route."
---

## Coordinates and boxes

Use `Coord::try_new(latitude, longitude)` for external input. Latitude 91 produces `CoordError::LatOutOfRange`. Keep latitude in −90…90 and longitude in −180…180. `BoundingBox::try_new` takes the south-west corner first. A minimum latitude above the maximum gives `BBoxError::MinLatGreaterThanMax`.

### CoordError

```text
pub enum CoordError {
    LatOutOfRange { value: f64 },   // lat < -90 or > 90
    LngOutOfRange { value: f64 },   // lng < -180 or > 180
    LatNaN,
    LngNaN,
    LatInfinite { value: f64 },
    LngInfinite { value: f64 },
}
```

### BBoxError

```text
pub enum BBoxError {
    MinLatGreaterThanMax { min: f64, max: f64 },
    MinLngGreaterThanMax { min: f64, max: f64 },
    LatOutOfRange { value: f64 },
    LngOutOfRange { value: f64 },
    NaN { field: &'static str },
    Infinite { field: &'static str, value: f64 },
}
```

### RoutingProgress Variants

| Variant | Description |
|---------|-------------|
| `CheckingCache { percent }` | Checking in-memory and file caches |
| `DownloadingNetwork { percent, bytes }` | Downloading from Overpass API |
| `ParsingOsm { percent, nodes, edges }` | Parsing OSM JSON response |
| `BuildingGraph { percent }` | Building routing graph |
| `ComputingMatrix { percent, row, total }` | Computing travel time matrix |
| `ComputingGeometries { percent, pair, total }` | Computing route geometries |
| `Complete` | Operation finished |

## Types at a glance

### Structs

| Type | Description |
|------|-------------|
| `Coord` | Geographic coordinate (lat, lng) |
| `BoundingBox` | Rectangular geographic region |
| `NetworkConfig` | Configuration for network loading |
| `SpeedProfile` | Road type speed mapping |
| `RoadNetwork` | Core routing graph |
| `NetworkRef` | Zero-cost reference to cached network |
| `RouteResult` | Single route with geometry |
| `SnappedCoord` | Coordinate snapped to road network |
| `TravelTimeMatrix` | N x N travel time matrix with same-path route distances |
| `Slowdown` | Road classes and an optional area that take longer to drive |
| `SlowdownError` | A slowdown factor that is not a finite number above zero |
| `CacheStats` | Cache statistics and metrics |
| `EncodedSegment` | Pre-encoded route segment |

### Enums

| Type | Description |
|------|-------------|
| `CoordError` | Coordinate validation errors |
| `BBoxError` | Bounding box validation errors |
| `RoutingError` | Routing operation errors |
| `RoutingProgress` | Progress reporting events |
| `Objective` | Routing objective (Time, Distance) |
| `RoadClass` | An edge's road class, from its OpenStreetMap `highway` tag |
| `TravelMode` | How a network is travelled: car, bicycle or foot |

### Constants

| Constant | Value | Description |
|----------|-------|-------------|
| `UNREACHABLE` | `i64::MAX` | Sentinel for unreachable pairs |

---

[Choose a snapping policy](/docs/solverforge-maps/routing/) · [Inspect the cache](/docs/solverforge-maps/caching/).
