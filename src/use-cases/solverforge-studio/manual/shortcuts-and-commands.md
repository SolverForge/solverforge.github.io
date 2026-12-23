---
layout: studio_manual
title: "Shortcuts and commands"
description: "Every key, and every operation an agent or script can call."
---

`Ctrl+K` is the one to remember. It searches models, datasets, rules, runs and commands, and
forgives missing letters: `rst btwn` finds *Rest between shifts*.

## Shortcuts

You can change all of these in **Keyboard**, under **Settings**. Keys separated by a comma are
pressed one after the other: G, then D.

<% site.data.studio_app.shortcuts.group_by { |s| s["group"] }.each do |group, list| %>
<h3><%= group %></h3>
<table>
<thead><tr><th>Action</th><th>Keys</th></tr></thead>
<tbody>
<% list.each do |s| %><tr><td><%= s["title"] %></td><td><%= s["keys"].join(" or ") %></td></tr>
<% end %></tbody>
</table>
<% end %>

On a map, M changes the style. In a schedule, the arrow keys move between tasks and Enter ranks
an open one.

## Commands

These are the operations behind the interface. Run one with `studio-service call`, giving it a JSON
object, and it prints a JSON answer:

```sh
printf '%s\n' '{}' | studio-service call datasets
```

`studio-service catalog` prints the exact input each one takes. Three habits keep writes safe:

- read first, and pass back the revision or token you received;
- preview before you apply;
- give each write its own `request_id`, and reuse it only to retry that same write.

<table class="studio-manual__commands">
<thead><tr><th>Command</th><th>What it does</th></tr></thead>
<tbody>
<% site.data.studio_app.commands.each do |c| %><tr id="command-<%= c["name"] %>"><td><code><%= c["name"] %></code></td><td><%= c["description"] %></td></tr>
<% end %></tbody>
</table>
