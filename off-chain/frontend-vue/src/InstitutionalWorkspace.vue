<script setup lang="ts">
import {provide} from 'vue';
import App from './App.vue';
import {createLab,labKey} from './composables/lab.ts';
import {createInstitutionalClient} from './api/institutional.ts';
import {indexedJournal} from './api/institutional-journal.ts';
const props=defineProps<{principal:string;workspace:string}>();
const client=createInstitutionalClient({principal:props.principal,workspace:props.workspace,journal:indexedJournal()});
const lab=createLab(client,client);provide(labKey,lab);
</script>
<template><App/></template>
