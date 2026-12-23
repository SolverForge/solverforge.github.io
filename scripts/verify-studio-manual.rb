#!/usr/bin/env ruby
# frozen_string_literal: true

# The SolverForge Studio manual against the app it describes
# (src/_data/studio_app.json, written by import-studio-manual.rb):
#
# - every chapter in src/_data/studio_manual.yml exists, and every page is listed;
# - every **bold** name is a label the app shows on screen;
# - every destination in Studio's sidebar and Settings is explained;
# - every manual link and image resolves.
#
# With --repo STUDIO_CHECKOUT it also requires the data to match that checkout.
require "json"
require "yaml"

module VerifyStudioManual
  ROOT = File.expand_path("..", __dir__)
  DIR = File.join(ROOT, "src/use-cases/solverforge-studio/manual")
  BASE = "/use-cases/solverforge-studio/manual/"
  DESTINATIONS = %w[Problems Search Check Formulations Models Datasets Profiles Runs Experiments Artifacts Sessions
                    Settings Appearance Keyboard Network Data Connections About].freeze
  # Bold in running text that names a thing instead of a label.
  TERMS = ["bold", "model", "dataset", "profile", "run", "formulation", "Problem", "Hard", "Medium", "Soft", "bound",
           "You have a roster or a set of stops.", "You have a mathematical model that is too slow.",
           "Your problem fits none of the models."].freeze

  module_function

  def run(argv)
    app = JSON.parse(File.read(File.join(ROOT, "src/_data/studio_app.json")))
    listed = YAML.safe_load_file(File.join(ROOT, "src/_data/studio_manual.yml"))["parts"].flat_map { |p| p["chapters"] }
    pages = Dir[File.join(DIR, "*.md")].to_h { |f| [File.basename(f, ".md"), File.read(f)] }
    failures = []
    failures << "listed twice: #{listed.tally.select { |_, n| n > 1 }.keys}" unless listed.uniq == listed
    (listed - pages.keys).each { |slug| failures << "missing chapter #{slug}.md" }
    (pages.keys - listed - ["index"]).each { |slug| failures << "#{slug}.md is not in studio_manual.yml" }

    # "Find a flagged shift (%1)" is written without its count.
    exact = app["labels"].flat_map { |l| [l, l.sub(/ \(?%\d\)?\z/, "")] }.to_h { |l| [l, true] }
    patterns = app["labels"].select { |l| l.match?(/%\d/) && l.gsub(/%\d/, "").count("A-Za-z") >= 4 }
                            .map { |l| /\A#{Regexp.escape(l).gsub(/%\d/, ".+")}\z/ }
    bold = Hash.new { |h, k| h[k] = [] }
    pages.each do |slug, text|
      prose = text.gsub(/^```.*?^```/m, "")
      prose.scan(/\*\*(.+?)\*\*/m).flatten.each { |name| bold[name.gsub(/\s+/, " ")] << slug }
      failures.concat(check_links(slug, text, pages))
    end
    bold.each do |name, slugs|
      next if TERMS.include?(name) || exact[name] || patterns.any? { |p| p.match?(name) }
      failures << "#{slugs.uniq.join(", ")}: **#{name}** is not on any Studio screen"
    end
    DESTINATIONS.each do |name|
      failures << "the app no longer shows #{name}" unless exact[name]
      failures << "no chapter explains #{name}" unless bold.key?(name)
    end
    if (at = argv.index("--repo"))
      require_relative "import-studio-manual"
      live = StudioApp.read(argv.fetch(at + 1))
      %w[labels shortcuts commands].each { |k| failures << "#{k} differ from #{live["commit"][0, 12]}; rerun import-studio-manual.rb" unless live[k] == app[k] }
    end
    if failures.empty?
      puts "[verify-studio-manual] OK: #{listed.size} chapters, #{bold.size - (bold.keys & TERMS).size} on-screen names, Studio #{app["commit"][0, 12]}"
    else
      failures.each { |f| warn "[verify-studio-manual] #{f}" }
      exit 1
    end
  end

  def check_links(slug, text, pages)
    text.scan(/(!?)\[[^\]]*\]\(([^)\s]+)\)/m).filter_map do |image, url|
      if image == "!"
        "#{slug}: no image #{url}" unless File.file?(File.join(ROOT, "src", url))
      elsif url.start_with?(BASE)
        target, anchor = url.delete_prefix(BASE).split("#")
        target = target.to_s.delete_suffix("/")
        page = pages[target.empty? ? "index" : target]
        next "#{slug}: links to missing chapter #{target}" unless page
        next unless anchor
        ids = page.scan(/^## (.+)$/).flatten.map { |h| h.downcase.gsub(/[^a-z0-9 -]/, "").tr(" ", "-") }
        "#{slug}: no heading ##{anchor} in #{target}" unless ids.include?(anchor)
      end
    end
  end
end

VerifyStudioManual.run(ARGV) if $PROGRAM_NAME == __FILE__
