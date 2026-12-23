---
layout: studio_manual
title: "The Studio manual"
description: "Read it in order the first time. After that, use the list to find your place."
---

SolverForge Studio plans things: who works which shift, which van goes where,
which machine runs which job. You give it a problem, it searches for a good
plan, and you can ask why the plan looks the way it does.

The first three chapters take you from nothing to a finished roster. The rest
of the manual is about changing that plan, using your own data, checking the
answer and building an optimizer of your own.

Names in **bold** are written exactly as they appear on screen.

<%= render UseCase::Manual.new(site: site, part: :contents) %>

This manual describes the current `master` of
[SolverForge Studio](https://github.com/SolverForge/solverforge-studio), at commit
`<%= site.data.studio_app.commit[0, 7] %>`. A released build can differ from it.
