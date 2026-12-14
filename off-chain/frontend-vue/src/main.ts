import { createApp } from 'vue';
import { createRouter, createWebHashHistory } from 'vue-router';
import App from './App.vue';
import ProjectsView from './views/ProjectsView.vue';
import OverviewView from './views/OverviewView.vue';
import ParticipantsView from './views/ParticipantsView.vue';
import { createLab, labKey } from './composables/lab.ts';
import './style.css';

// Hash routing: no requiere ampliar las rutas HTTP del servidor.
const router = createRouter({ history: createWebHashHistory(), routes: [
  { path: '/', name: 'projects', component: ProjectsView },
  { path: '/resumen', name: 'overview', component: OverviewView },
  { path: '/participantes', name: 'participants', component: ParticipantsView },
  { path: '/:pathMatch(.*)*', redirect: '/' },
] });
createApp(App).provide(labKey, createLab()).use(router).mount('#app');
