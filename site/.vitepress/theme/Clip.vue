<script setup lang="ts">
import { withBase } from "vitepress";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import media from "../media.json";
import { useApp, type AppId } from "./use-app";

const props = defineProps<{ name: string; alt: string; app?: AppId }>();
const app = useApp(() => props.app);
const clip = computed(() => {
  const found = (media as any)[`${app.value}-deck`].clips[props.name];
  if (!found) throw new Error(`No clip "${props.name}" for ${app.value}-deck`);
  return found as { w: number; h: number };
});
const file = (end: string) => withBase(`/media/${app.value}-deck/${props.name}${end}`);
const video = ref<HTMLVideoElement>();
let seen: IntersectionObserver | undefined;

// Plays while it is on screen. With reduced motion it waits for the play button.
onMounted(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  seen = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) void video.value?.play().catch(() => undefined);
      else video.value?.pause();
    },
    { threshold: 0.3 },
  );
  if (video.value) seen.observe(video.value);
});
onBeforeUnmount(() => seen?.disconnect());
</script>

<template>
  <figure class="media">
    <video
      ref="video"
      :src="file('.mp4')"
      :poster="file('-poster.webp')"
      :width="clip.w"
      :height="clip.h"
      :aria-label="alt"
      muted
      loop
      playsinline
      controls
      preload="none"
    />
  </figure>
</template>
