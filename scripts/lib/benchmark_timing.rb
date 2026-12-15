# frozen_string_literal: true

module BenchmarkTiming
  POLICY = "wall-110-v1"

  def self.within_tolerance?(row)
    seconds = row.fetch("actual_time_seconds")
    seconds.is_a?(Numeric) && seconds.between?(0, row.fetch("time_limit_seconds") * 1.1)
  end

  def self.eligible?(row)
    within_tolerance?(row) && !row.fetch("watchdog_killed")
  end
end
