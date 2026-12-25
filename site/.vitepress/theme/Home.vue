<script setup lang="ts">
import { withBase } from "vitepress";
import { ref } from "vue";
import type { AppId } from "./use-app";

const app = ref<AppId>("chrome");
</script>

<template>
  <div class="home">
    <header>
      <h1>A tab search that does something with your tabs</h1>
      <p>
        Find any tab, act on fifty at once, and keep every issue, pull request, todo and timer
        beside them. For Chrome and for Zen Browser. Free, open source, no account.
      </p>
    </header>

    <div class="twins">
      <article>
        <Shot
          app="chrome"
          name="chrome-search"
          alt="Chrome Deck's search over a page in Chrome, with tabs, spaces, todos and the issue navigator"
        />
        <h2>Chrome Deck</h2>
        <p>
          The deck, plus the sidebar Chrome does not have: spaces, folders, and pins that stay when
          you close them.
        </p>
        <a class="go" :href="withBase('/chrome-deck/')">Chrome Deck guide</a>
        <a :href="withBase('/chrome-deck/install')">Install</a>
      </article>
      <article>
        <Shot app="zen" name="space-theme" alt="Zen Deck's search in a space with its own colour" />
        <h2>Zen Deck</h2>
        <p>
          The deck on top of Zen's own spaces and folders. What you do in one shows in the other at
          once.
        </p>
        <a class="go" :href="withBase('/zen-deck/')">Zen Deck guide</a>
        <a :href="withBase('/zen-deck/install')">Install</a>
      </article>
    </div>

    <section class="dev">
      <div>
        <h2>Made for people who live in issues and pull requests</h2>
        <p>
          The deck recognises GitHub and GitLab tabs. It puts them in a list of their own, by
          project, with their labels, their target branch and the issue they belong to. Your own
          GitLab server works too.
        </p>
        <a class="go" :href="withBase('/chrome-deck/issues-and-requests')">How it works</a>
      </div>
      <Shot
        app="chrome"
        name="issue-navigator"
        alt="Issues and requests grouped by project and issue"
      />
    </section>

    <section>
      <h2>As simple or as complete as you want</h2>
      <p class="lead">
        Not a developer? Start at Simple. This slider is in the settings of both extensions. Move it
        to see what each step adds.
      </p>
      <div class="which" role="group" aria-label="Extension">
        <button type="button" :aria-pressed="app === 'chrome'" @click="app = 'chrome'">
          Chrome Deck
        </button>
        <button type="button" :aria-pressed="app === 'zen'" @click="app = 'zen'">Zen Deck</button>
      </div>
      <Features :key="app" :app="app" :start="1" />
    </section>
  </div>
</template>
