---
title: Documentation
linkTitle: Docs
menu: { main: { weight: 20 } }
---

<h1>Documentation</h1>

**[Learn](/docs/getting-started/)** · Choose a first project or [learn how planning works](/docs/concepts/what-is-planning/).

**Manuals** · [Rust](/docs/solverforge/) · [CLI](/docs/solverforge-cli/) · [Python](/docs/solverforge-python/) · [Studio](/use-cases/solverforge-studio/) ([manual](/use-cases/solverforge-studio/manual/) · [models and rules](/docs/solverforge-studio/)) · [Maps](/docs/solverforge-maps/) · [UI](/docs/solverforge-ui/) · [Bench](/docs/solverforge-bench/)

**[Reference](/reference/)** · Look up a setting, trace the runtime or extend scoring. [Check current releases](/docs/status-and-roadmap/) or [browse the Markdown index](/llms.txt).

## Start Here

<div class="card-grid">
  <%= render Ui::Card.new(title: "Overview", href: relative_url('/docs/overview/'), icon: "fa-solid fa-compass") do %>
What SolverForge solves, when to use it, and how it differs from mathematical solvers.
  <% end %>
  <%= render Ui::Card.new(title: "Status & Roadmap", href: relative_url('/docs/status-and-roadmap/'), icon: "fa-solid fa-road") do %>
Current release, published package status, runtime surface, and roadmap.
  <% end %>
  <%= render Ui::Card.new(title: "Getting Started", href: relative_url('/docs/getting-started/'), icon: "fa-solid fa-terminal") do %>
Start with the CLI shell, then continue into a complete hospital, lessons, deliveries, or field-service use case.
  <% end %>
  <%= render Ui::Card.new(title: "Python", href: relative_url('/docs/solverforge-python/'), icon: "fa-solid fa-code") do %>
Write Python models with explicit decorators, metadata, and callbacks, then compile them into the native SolverForge runtime from PyPI or the tagged source line.
  <% end %>
</div>

## Worked Use Cases

<div class="card-grid">
  <%= render Ui::Card.new(title: "Hospital Use Case", href: relative_url('/docs/getting-started/solverforge-hospital-use-case/'), icon: "fa-solid fa-calendar-days") do %>
Scalar assignment, retained jobs, schedule constraints, and browser updates in one worked app.
  <% end %>
  <%= render Ui::Card.new(title: "Lessons Use Case", href: relative_url('/docs/getting-started/solverforge-lessons-use-case/'), icon: "fa-solid fa-school") do %>
Lesson timetabling with teachers, cohorts, rooms, two scalar variables, retained jobs, and timetable views.
  <% end %>
  <%= render Ui::Card.new(title: "Deliveries Use Case", href: relative_url('/docs/getting-started/solverforge-deliveries-use-case/'), icon: "fa-solid fa-route") do %>
List-variable vehicle routing with maps, retained snapshots, and insertion recommendations.
  <% end %>
  <%= render Ui::Card.new(title: "FSR Use Case", href: relative_url('/docs/getting-started/solverforge-fsr-use-case/'), icon: "fa-solid fa-screwdriver-wrench") do %>
Field-service routing with technicians, skills, shifts, road-network travel, and route geometry.
  <% end %>
</div>

## Runtime Reference

<div class="card-grid">
  <%= render Ui::Card.new(title: "Constraint Factory Methods", href: relative_url('/docs/solverforge/constraints/constraint-factory-methods/'), icon: "fa-solid fa-filter") do %>
Generated accessors, source-aware streams, joins, projections, collections, and scoring terminals.
  <% end %>
  <%= render Ui::Card.new(title: "Solver Configuration", href: relative_url('/docs/solverforge/solver/configuration/'), icon: "fa-solid fa-sliders") do %>
`solver.toml`, phase configuration, move selectors, acceptors, foragers, and facade exports.
  <% end %>
  <%= render Ui::Card.new(title: "Projected Scoring Rows", href: relative_url('/docs/solverforge/constraints/projected-scoring-rows/'), icon: "fa-solid fa-table-list") do %>
Retained scoring-only rows from projections, joined pairs, and directed self-joins.
  <% end %>
  <%= render Ui::Card.new(title: "SolverManager", href: relative_url('/docs/solverforge/solver/solver-manager/'), icon: "fa-solid fa-arrows-rotate") do %>
Retained solve lifecycle, snapshots, events, analysis, pause, resume, cancel, and delete.
  <% end %>
</div>

## Companion Crates

<div class="card-grid">
  <%= render Ui::Card.new(title: "solverforge-maps", href: relative_url('/docs/solverforge-maps/'), icon: "fa-solid fa-route") do %>
Road-network loading, routing, matrices, route geometry, and map-backed planning helpers.
  <% end %>
  <%= render Ui::Card.new(title: "solverforge-ui", href: relative_url('/docs/solverforge-ui/'), icon: "fa-solid fa-display") do %>
Frontend assets, lifecycle adapters, retained-job controls, and scheduling views.
  <% end %>
  <%= render Ui::Card.new(title: "solverforge-bench", href: relative_url('/docs/solverforge-bench/'), icon: "fa-solid fa-chart-line") do %>
Benchmark harness, CVRP and employee-scheduling runs, TOML configuration, and PostgreSQL result storage.
  <% end %>
  <%= render Ui::Card.new(title: "Crate & Runtime Map", href: relative_url('/reference/crate-map/'), icon: "fa-solid fa-diagram-project") do %>
Which crate or companion repository owns each part of the runtime surface.
  <% end %>
</div>
