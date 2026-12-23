---
layout: studio_manual
title: "Work with an agent"
description: "Connect Pi or Hermes, and know what each may touch."
---

An agent can write a model, convert your data, start runs and explain a result in a chat
beside your work. Studio does everything else without one.

There are two. **Pi** comes with Studio and needs a key from a model provider. **Hermes** is a
separate program you may already use.

## Connect Pi

1. Open **Settings** and choose **Connections**.
2. Enter the **Provider ID, e.g. anthropic** and your **API key**.
3. Press **Save key**.
4. Start a **New session** with Pi selected and send a message.

Saving a key doesn't test it. The first message does.

Pi works as you. It can change files anywhere your account can, including outside the
folder you gave it, and it doesn't ask first.

## Connect Hermes

With Hermes on the same computer, leave **Gateway address** blank and Studio finds it. For
another computer, enter its address and press **Connect**. Use an `https` address on any
network you don't control, because `http` sends your sign-in unprotected.

**Remember me** saves a session token in your system's credential store. Studio never saves
your password.

Hermes decides which commands need your permission. When it asks, the chat shows **Allow once**
and **Deny**. **Command approvals** in **Connections** changes that for every chat on the Hermes
profile, including chats outside Studio.

A Hermes on another computer can talk to you, but it can't reach the files or the
solver on this one.

## Talk to it

`Ctrl+N` starts a session and `Ctrl+J` shows or hides the chat. **Choose directory…** gives the agent
a folder to work in. The Problem beside it files the conversation with your work.

While an agent is working you can write to it. The line under the message box says whether
Enter will steer it, queue your message or stop it.

Select something in **Check** and press the button that asks about it. The agent receives the
selection, the plan and the source line, so you don't have to describe them.

Ask for things you can check. "Import `march.xlsx` as an employee scheduling dataset and
tell me how many shifts you read" is a good request. "Make the roster better" is not.

**Sessions** finds old conversations by title, folder, agent and model. Pin the ones you
return to. Two agents can work at once, but don't let both edit the same file.

## Let an agent use Studio from outside

Any program on this computer that can run a command can use Studio. `studio-service catalog`
lists the operations and what each expects. Arguments go in as JSON:

```sh
printf '%s\n' '{}' | studio-service call models
```

All of them are listed in
[Shortcuts and commands](/use-cases/solverforge-studio/manual/shortcuts-and-commands/#commands).
Work started this way appears in Studio like any other.
