<script setup lang="ts">
import { computed } from 'vue';
import { formatAmount } from '../api/contracts.ts';
import type { WireAmount } from '../api/contracts.ts';
const props = defineProps<{ label: string; amount: WireAmount; unit: string }>();
const formatted = computed(() => formatAmount(props.amount, props.unit));
</script>
<template>
  <article class="panel metric p-4 min-w-0">
    <p class="muted text-sm">{{ label }}</p>
    <p class="money mt-3 font-semibold tabular-nums">{{ formatted }}</p>
  </article>
</template>
