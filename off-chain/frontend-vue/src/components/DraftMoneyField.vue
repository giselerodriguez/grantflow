<script setup lang="ts">
import { ref, watch } from 'vue';
import { centavosToPesos, pesosToCentavos } from '../api/draft-presentation.ts';
import type { Obj } from '../api/contracts.ts';

const props = defineProps<{
  id: string; modelValue: string; owner: Obj; pesos: boolean;
  unit: string; invalid: boolean; described?: string;
}>();
const emit = defineEmits<{ update: [value: string] }>();
const inPesos = ref(false);
const raw = ref('');
function reset() {
  inPesos.value = false;
  raw.value = '';
}
watch(() => [props.owner, props.pesos, props.unit], reset);
watch(() => props.modelValue, value => {
  if (inPesos.value && (pesosToCentavos(raw.value) ?? '') !== value) {
    raw.value = centavosToPesos(value) ?? '';
  }
});
function toggle() {
  if (!inPesos.value) raw.value = centavosToPesos(props.modelValue) ?? '';
  inPesos.value = !inPesos.value;
}
function edit(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (!inPesos.value) { emit('update', value); return; }
  raw.value = value;
  // Un texto incompleto/inválido elimina el valor anterior; jamás confirma ese valor.
  emit('update', pesosToCentavos(value) ?? '');
}
</script>
<template>
  <div class="grid gap-1">
    <input :id="id" :value="inPesos ? raw : modelValue" type="text"
      :inputmode="inPesos ? 'decimal' : 'numeric'"
      class="field w-full" :aria-invalid="invalid || (inPesos && raw !== '' && pesosToCentavos(raw) === null)"
      :aria-describedby="[`${id}-unit`, described].filter(Boolean).join(' ')" @input="edit" />
    <p :id="`${id}-unit`" class="muted text-xs">
      {{ inPesos ? 'Pesos argentinos, sin separador de miles; hasta dos decimales (ej. 1250,50).' : `Unidad mínima: ${unit || 'sin declarar'}.` }}
    </p>
    <p v-if="inPesos && raw !== '' && pesosToCentavos(raw) === null" class="notice notice-error text-sm">
      Importe inválido o fuera de rango. No se conserva el valor anterior.
    </p>
    <button v-if="pesos" type="button" class="button-secondary justify-self-start" @click="toggle">
      {{ inPesos ? 'Ingresar en centavos' : 'Ingresar en pesos' }}
    </button>
  </div>
</template>
