<script setup lang="ts">
import { computed } from 'vue';
import { amount, formatAmount } from '../api/contracts.ts';
import type { WireAmount } from '../api/contracts.ts';
const props = defineProps<{ label: string; amount: WireAmount; unit: string; rawUnits?: boolean }>();
const formatted = computed(() => props.rawUnits ? `${BigInt(amount(props.amount).$bigint).toLocaleString('es-AR')} ${props.unit}` : formatAmount(props.amount, props.unit));
</script>
<template>
  <article class="panel metric p-4 min-w-0">
    <p class="muted text-sm">{{ label }}</p>
    <p class="money mt-3 font-semibold tabular-nums">{{ formatted }}</p>
  </article>
</template>
