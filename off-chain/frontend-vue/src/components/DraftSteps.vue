<script setup lang="ts">
defineProps<{titles:string[];step:number;locked:boolean}>();
const emit=defineEmits<{go:[index:number]}>();
</script>
<template>
 <p class="muted text-sm mb-2">Paso {{step+1}} de {{titles.length}}</p>
 <nav aria-label="Pasos de creación" class="flex flex-wrap gap-2 mb-4"><button v-for="(title,index) in titles" :key="index" :class="step===index?'button-primary':'button-secondary'" type="button" :disabled="locked" :aria-current="step===index?'step':undefined" @click="emit('go',index)">{{index+1}}. {{title}}</button></nav>
</template>
