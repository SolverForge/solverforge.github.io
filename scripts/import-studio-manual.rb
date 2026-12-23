#!/usr/bin/env ruby
# frozen_string_literal: true

# Reads what the SolverForge Studio manual has to agree with straight from a
# Studio checkout, and writes it to src/_data/studio_app.json: the on-screen
# labels, the keyboard shortcuts and the service commands, with the commit
# they came from.
#
#   ruby scripts/import-studio-manual.rb /path/to/solverforge-studio
require "json"
require "open3"

module StudioApp
  DATA = File.expand_path("../src/_data/studio_app.json", __dir__)

  module_function

  def read(repo)
    commit, status = Open3.capture2("git", "-C", repo, "rev-parse", "HEAD")
    abort "not a git checkout: #{repo}" unless status.success?
    { "commit" => commit.strip, "labels" => labels(repo), "shortcuts" => shortcuts(repo), "commands" => commands(repo) }
  end

  def labels(repo)
    files = Dir[File.join(repo, "apps/studio/qml/*.qml")]
    abort "no QML files in #{repo}" if files.empty?
    files.flat_map { |f| File.read(f).scan(/qsTr\(("(?:[^"\\]|\\.)*")/).flatten }
         .map { |s| JSON.parse(s) }.uniq.sort
  end

  def shortcuts(repo)
    text = File.read(File.join(repo, "apps/studio/src/keys.rs"))
    found = text.scan(/Action \{\s*id: "([^"]+)",\s*title: "([^"]+)",\s*group: "([^"]+)",\s*defaults: &\[([^\]]*)\]/m)
    declared = text[/ACTIONS: \[Action; (\d+)\]/, 1].to_i
    abort "read #{found.size} shortcuts, keys.rs declares #{declared}" unless found.size == declared
    found.map { |id, title, group, keys| { "id" => id, "title" => title, "group" => group, "keys" => keys.scan(/"([^"]+)"/).flatten } }
  end

  def commands(repo)
    data = JSON.parse(File.read(File.join(repo, "crates/service/src/commands.json")))
    data = data["commands"] || data["tools"] || data if data.is_a?(Hash)
    list = data.is_a?(Hash) ? data.map { |name, value| value.merge("name" => value["name"] || name) } : data
    list.map { |c| { "name" => c.fetch("name"), "description" => c.fetch("description") } }
  end
end

if $PROGRAM_NAME == __FILE__
  repo = ARGV[0] or abort "usage: import-studio-manual.rb STUDIO_CHECKOUT"
  data = StudioApp.read(repo)
  File.write(StudioApp::DATA, "#{JSON.pretty_generate(data)}\n")
  puts "[import-studio-manual] #{data["commit"][0, 12]}: #{data["labels"].size} labels, #{data["shortcuts"].size} shortcuts, #{data["commands"].size} commands"
end
