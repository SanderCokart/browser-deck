<script setup lang="ts">
import { withBase } from "vitepress";
import { computed, ref } from "vue";
import media from "../media.json";
import { useApp, type AppId } from "./use-app";

const props = defineProps<{ name: string; alt: string; app?: AppId; width?: string }>();
const app = useApp(() => props.app);
const shot = computed(() => {
  const found = (media as any)[`${app.value}-deck`].shots[props.name];
  if (!found) throw new Error(`No screenshot "${props.name}" for ${app.value}-deck`);
  return found as { w: number; h: number; dark: boolean };
});
const src = (dark: boolean) =>
  withBase(`/media/${app.value}-deck/${props.name}${dark ? "-dark" : ""}.webp`);
const box = ref<HTMLDialogElement>();
</script>

<template>
  <figure class="media" :style="{ maxWidth: width ? `${width}px` : undefined }">
    <button type="button" :aria-label="`Enlarge: ${alt}`" @click="box?.showModal()">
      <img
        :class="{ 'light-only': shot.dark }"
        :src="src(false)"
        :alt="alt"
        :width="shot.w"
        :height="shot.h"
        loading="lazy"
      />
      <img
        v-if="shot.dark"
        class="dark-only"
        :src="src(true)"
        :alt="alt"
        :width="shot.w"
        :height="shot.h"
        loading="lazy"
      />
    </button>
    <dialog ref="box" :class="{ tall: shot.h > shot.w }" @click="box?.close()">
      <img :class="{ 'light-only': shot.dark }" :src="src(false)" :alt="alt" loading="lazy" />
      <img v-if="shot.dark" class="dark-only" :src="src(true)" :alt="alt" loading="lazy" />
    </dialog>
  </figure>
</template>
