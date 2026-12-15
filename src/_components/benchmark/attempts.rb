# frozen_string_literal: true

require "json"
require_relative "../../../scripts/lib/benchmark_timing"

class Benchmark::Attempts < Bridgetown::Component
  def initialize(problem:)
    @problem = problem
    snapshot = JSON.parse(File.read(File.expand_path("../../benchmarks/results.json", __dir__)))
    @rows = snapshot.fetch("results").select { |row| row.fetch("run_id") == problem.fetch("id") }
  end

  def status(row)
    return "Watchdog kill" if row.fetch("watchdog_killed")
    return "Excluded: no time" unless row["actual_time_seconds"]
    return "Excluded: above 110%" unless BenchmarkTiming.within_tolerance?(row)

    "Within tolerance"
  end
end
