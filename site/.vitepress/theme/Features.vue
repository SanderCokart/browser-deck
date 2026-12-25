<script setup lang="ts">
import { withBase } from "vitepress";
import { computed, ref } from "vue";
import { featuresFor, PRESETS } from "../features.mjs";
import { useApp, type AppId } from "./use-app";

const props = defineProps<{ app?: AppId; start?: number }>();
const app = useApp(() => props.app);
const level = ref(props.start ?? 3);
const groups = computed(() => featuresFor(app.value));
const all = computed(() => groups.value.flatMap((group) => group.items));
const on = computed(() => all.value.filter((item) => item.level <= level.value).length);
/** Only `code` is allowed in the texts, and they are our own. */
const code = (text: string) => text.replace(/`([^`]+)`/g, "<code>$1</code>");
</script>

<template>
  <section class="features">
    <div class="slider">
      <div class="slider-head">
        <strong>{{ PRESETS[level].name }}</strong>
        <span>{{ on }} of {{ all.length }} features</span>
      </div>
      <input
        v-model.number="level"
        type="range"
        min="0"
        max="3"
        step="1"
        aria-label="Complexity"
        :aria-valuetext="PRESETS[level].name"
        :style="{ '--at': `${(level / 3) * 100}%` }"
      />
      <div class="stops">
        <button
          v-for="(preset, index) in PRESETS"
          :key="preset.name"
          type="button"
          :aria-pressed="level === index"
          @click="level = index"
        >
          {{ preset.name }}
        </button>
      </div>
      <p>{{ PRESETS[level].line }}</p>
    </div>
    <div class="groups">
      <div v-for="group in groups" :key="group.title" class="group">
        <h3>{{ group.title }}</h3>
        <ul>
          <li v-for="item in group.items" :key="item.title" :class="{ off: item.level > level }">
            <a :href="withBase(`/${app}-deck/${item.page}`)">{{ item.title }}</a>
            <em v-if="item.level > level">{{ PRESETS[item.level].name }}</em>
            <span v-html="code(item.text)" />
            <ul v-if="item.sub.length">
              <li v-for="part in item.sub" :key="part" v-html="code(part)" />
            </ul>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
