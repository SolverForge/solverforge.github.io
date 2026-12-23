---
layout: studio_manual
title: "What Studio does"
description: "One model, many datasets, and a record of every plan."
---

Some decisions have too many possible answers to try them all. Fifty people and
five hundred shifts already allow more rosters than anyone could count. A
planner with experience finds one that works. An optimizer looks for one that
works better.

SolverForge is that optimizer. It builds a first plan, then makes small changes
and keeps the ones that help. Studio is where you give it a problem, watch it
work and decide whether to trust the result.

## The six things you will see everywhere

A **model** is a set of rules. *Employee scheduling* is a model: it knows that a
person cannot be in two places at once and that a night shift needs rest after
it. It knows nothing about your staff.

A **dataset** is one case for that model: these fifty people, these shifts, this
month.

A **profile** says how much each rule matters and how long to search.

A **run** is one attempt. It takes a dataset and a profile and produces a plan
with a score. Studio keeps every run, so a new attempt never replaces an old one.

A **formulation** is the same kind of problem written as equations, in an LP or
MPS file. You only need one if you already have it.

A **Problem** is the folder on your desk. It holds the formulations, runs and
experiments that belong to one piece of work. You can start without one.

## Three ways to use it

**You have a roster or a set of stops.** Use one of the four built-in models:
[employee scheduling](/docs/solverforge-studio/employee-scheduling/),
[task scheduling](/docs/solverforge-studio/task-scheduling/),
[pick-up and delivery routing](/docs/solverforge-studio/pickup-delivery-routing/) or
[field service routing](/docs/solverforge-studio/field-service-routing/).
Start with [your first plan](/use-cases/solverforge-studio/manual/first-plan/).

**You have a mathematical model that is too slow.** Keep it. Let SolverForge
search for a plan, then have Studio test that plan against your equations. Read
[Formulations](/use-cases/solverforge-studio/manual/formulations/).

**Your problem fits none of the models.** Describe it to a coding agent and
Studio builds a new model from what it writes. Read
[Build a model](/use-cases/solverforge-studio/manual/build-a-model/).

## What stays on your computer

Solving happens on your machine. Your datasets, plans and history are stored
there too. Studio goes online to download road maps, to build a model whose
dependencies you don't have yet, and to talk to an agent if you connect one.
You can solve, inspect and compare plans without any agent.
