---
title: Benchmarks
eyebrow: Measured performance
page_class: benchmarks-page
description: Latest full benchmark results from solverforge-bench, grouped by problem and labeled with the versions actually tested.
---

<% runs = Benchmark::Attempts.by_problem %>
<div class="benchmark-ui benchmark-picker" hidden>
  <nav aria-label="Benchmark problems">
    <% site.data.benchmarks.problems.each do |problem| %>
      <% id = problem.fetch('benchmark_name') %>
      <% item = site.data.benchmark_navigation.fetch(id) %>
      <button aria-controls="<%= id %>"><svg viewBox="0 0 30 30" aria-hidden="true"><path d="<%= item.fetch('icon') %>"/></svg><%= item.fetch('label') %></button>
    <% end %>
  </nav>
  <select aria-label="Problem" class="mobile">
    <% site.data.benchmarks.problems.each do |problem| %>
      <option value="<%= problem.fetch('benchmark_name') %>"><%= problem.fetch('title') %></option>
    <% end %>
  </select>
</div>

<% site.data.benchmarks.problems.each do |problem| %>
<section class="benchmark-problem" id="<%= problem.fetch('benchmark_name') %>">
  <% attempts = runs.fetch(problem.fetch('benchmark_name')) %>
  <%= render Benchmark::Comparison.new(problem: problem, links: site.data.benchmark_solvers, attempts: attempts) %>
  <details class="benchmark-breakdown">
    <summary><%= problem['scale'] ? 'Scale measurements and scores' : 'Coverage, first qualifying budgets and quality charts' %></summary>
    <% if problem['scale'] %>
      <%= render Benchmark::Scale.new(problem: problem) %>
    <% else %>
      <%= render Benchmark::Charts.new(problem: problem) %>
    <% end %>
  </details>
  <details>
    <summary>All measurements by budget</summary>
  <% problem.fetch('time_limits_seconds').sort.each_with_index do |budget, index| %>
    <% if index > 0 %><details><summary><%= budget %>-second budget</summary><% else %><h3><%= budget %>-second budget</h3><% end %>
    <div class="benchmark-table" data-budget="<%= budget %>" role="region" aria-label="<%= problem.fetch('title') %>, <%= budget %>-second results" tabindex="0">
      <table>
        <thead><tr><th scope="col">Solver / tested version</th><th scope="col">Feasible</th><th scope="col">Mean gap</th><th scope="col">Mean cost</th><th scope="col">Runtime (feasible)</th><th scope="col">Mean runtime</th><th scope="col">Above 110%</th><th scope="col">Errors</th><th scope="col">Watchdog kills</th></tr></thead>
        <tbody>
          <% killed = attempts.select { |r| r['watchdog_killed'] && r['time_limit_seconds'] == budget }.group_by { |r| r['solver'] } %>
          <% solver_rank = problem.fetch('solver_orders').fetch(budget.to_s).each_with_index.to_h %>
          <% problem.fetch('summaries').select { |row| row.fetch('budget') == budget }.sort_by { |row| solver_rank.fetch(row.fetch('solver'), 999) }.each do |row| %>
            <tr class="<%= row.fetch('solver').start_with?('solverforge') ? 'benchmark-solverforge' : '' %>">
              <th scope="row"><%= row.fetch('solver') %> <small><%= row.fetch('version') %></small></th>
              <td><%= row.fetch('feasible') %> / <%= row.fetch('total') %></td>
              <td><%= row['gap_percent'].nil? ? '—' : format('%.2f%%', row.fetch('gap_percent')) %> <small>(<%= row.fetch('quality_samples') %> samples)</small></td>
              <td><%= row['mean_cost'].nil? ? '—' : format('%.2f', row.fetch('mean_cost')) %> <small>(<%= row.fetch('cost_samples') %> samples)</small></td>
              <td><%= row['mean_feasible_seconds'].nil? ? '—' : format('%.2f s', row.fetch('mean_feasible_seconds')) %></td>
              <td><%= row['mean_seconds'].nil? ? '—' : format('%.2f s', row.fetch('mean_seconds')) %></td>
              <td><%= row.fetch('over_budget') %> / <%= row.fetch('total') %></td>
              <td><%= row.fetch('errors') %></td><td><%= killed.fetch(row['solver'], []).size %></td>
            </tr>
          <% end %>
        </tbody>
      </table>
    </div>
    <% if index > 0 %></details><% end %>
  <% end %>
  </details>
  <%= render Benchmark::Attempts.new(problem: problem, rows: attempts) %>
  <details class="benchmark-provenance">
    <summary>Run provenance, tested solvers and cost sources</summary>
  <p class="benchmark-solvers">
    Solvers:
    <% problem.fetch('solvers').each_with_index do |solver, index| %><%= ', ' if index > 0 %><% entry = site.data.benchmark_solvers.fetch(solver) %><a href="<%= entry.fetch('url') %>" data-solver="<%= solver %>"><%= entry.fetch('name') %></a> (<code><%= solver %></code>)<% end %>
  </p>
  <% if problem['scale'] %>
    <p class="benchmark-references">
      No published reference values exist for this synthetic instance; solvers are compared with each other by score.
    </p>
  <% elsif problem.fetch('reference_present') %>
    <p class="benchmark-references">
      <% if problem.fetch('reference_covers_run') %>
        Reference values for all <strong><%= problem.fetch('instances') %></strong> instances, from
      <% else %>
        Reference values cover <strong><%= problem.fetch('reference_covered_run_instances') %></strong> of
        <strong><%= problem.fetch('instances') %></strong> instances in this run — the catalog holds
        <%= problem.fetch('reference_instances') %> published values for this problem, on
        history/week tuples this run does not select — so their mean gap is not shown. The values come from
      <% end %>
      <% problem.fetch('reference_sources').each_with_index do |source, index| %><%= ', ' if index > 0 %><%= source.fetch('name') %> (<%= source['revision'] %>)<% end %>:
      <% if problem.fetch('reference_kinds').include?('known_optimum') && problem.fetch('reference_kinds').include?('best_known_upper_bound') %>
        proven optima where the source closed the instance, best known bounds otherwise.
      <% elsif problem.fetch('reference_kinds').include?('known_optimum') %>
        all proven optima.
      <% else %>
        best known bounds, not proven optima.
      <% end %>
    </p>
  <% else %>
    <p class="benchmark-references">
      No published reference values exist for this problem's instances, so the mean gap is not shown;
      feasibility is the comparison this run supports.
    </p>
  <% end %>
    <% if problem['source_result_count'] %>
      <p>Showing <%= problem.fetch('result_count') %> of <%= problem.fetch('source_result_count') %> recorded attempts. The published comparison and download omit a retired solver.</p>
    <% end %>
    <% if (extra = problem['additional_source']) %>
      <p><%= site.data.benchmark_solvers.fetch(extra['solver']).fetch('short') %> results come from the previous full run on the same inputs and budgets, completed <%= extra['completed_at'] %> (UTC). Run <code><%= extra['id'] %></code> · harness <a href="https://github.com/SolverForge/solverforge-bench/commit/<%= extra['git_commit'] %>"><code><%= extra['git_commit'][0, 12] %></code></a>.</p>
      <p>All other solvers:</p>
    <% end %>
    <p>Full canonical <%= problem['nightly'] == false ? 'candidate run' : 'nightly candidate' %> · completed <%= problem.fetch('completed_at') %> (UTC). The warehouse's publication checks passed; the benchmark repository was clean.</p>
    <p>Run <code><%= problem.fetch('id') %></code><br />Harness commit <a href="https://github.com/SolverForge/solverforge-bench/commit/<%= problem.fetch('git_commit') %>"><code><%= problem.fetch('git_commit')[0, 12] %></code></a>.</p>
  </details>
</section>
<% end %>

<% site.data.benchmarks.unavailable.each do |problem| %>
<section class="benchmark-unavailable" id="<%= problem.fetch('id') %>">
  <h2><%= problem.fetch('title') %></h2>
  <p>No publishable full canonical run is available in the warehouse. Smaller quick runs are not substituted.</p>
</section>
<% end %>

<div class="benchmark-metadata">
  <span><%= site.data.benchmarks.problems.length %> problems · <%= site.data.benchmarks.problems.sum { |p| p.fetch('result_count') } %> recorded results · wall-110-v1</span>
  <a download href="<%= relative_url '/benchmarks/results.json' %>">↓ Download results JSON</a>
</div>

<details markdown="1" class="benchmark-method">
<summary>How the benchmark works</summary>

The comparison uses **full canonical runs**, with the versions actually tested. See each problem’s provenance for the source runs.
Quick and partial runs are excluded; these are not measurements of newer releases.

**Official scoring · wall-110-v1.** Every solver, including SolverForge, gets the same
wall-time cutoff: **110% of the requested budget**, inclusive. This snapshot was
rescored from the recorded times. Later returns stay in the per-instance tables, download and
attempt count, but earn no credit for coverage, quality or score.

Each gate ranks **feasibility → earlier-gate feasibility → solution quality**.
Only hard-feasible results within tolerance count. Among solvers with equal current coverage, more valid
solutions at 1s wins first, then at 10s where applicable; quality breaks the
remaining tie. Equal mean gaps are ordered by lower mean cost, then solver ID.
**0% gap matches the reference.** Without references, lower validated mean cost
is shown instead. Quality averages cover feasible results only; different solved
subsets are not a like-for-like quality comparison. Problems are compared separately.

The two **large-scale** problems at the end run one synthetic instance each, far
larger than the catalog instances above, with a single 300-second budget. Their
instances are generated, so they carry no reference values: solvers rank by
score, fewer hard-constraint violations first, then lower soft cost.

Gates are independent runs with requested budgets, not samples of one continuous
search. First feasible gate means the earliest tested budget that returned a
hard-feasible result within tolerance for that instance; it is not the instant feasibility was
discovered. No first-incumbent timestamps were recorded.

Wall time covers the worker from launch through completion. “Above 110%” counts
all attempts past the cutoff. The feasible runtime and quality columns use only
qualifying results. Mean runtime includes all attempts. Elapsed time never breaks a tie.

The watchdog stops workers after the requested budget plus **25% or 5 seconds,
whichever is greater**. For a 1-second request, results count through 1.1 seconds;
the watchdog stops a worker still running at 6 seconds. A killed worker earns no credit.

Diagnostic flags come from the harness. Timing exclusions use the official cutoff and watchdog status independently of those flags.

</details>

[How we benchmark SolverForge](<%= relative_url '/blog/technical/2026/05/14/how-we-benchmark-solverforge/' %>) ·
[Benchmark source](https://github.com/SolverForge/solverforge-bench)