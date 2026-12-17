import ComparisonView from './views/ComparisonView.vue';
import HistoryView from './views/HistoryView.vue';
import ClosingView from './views/ClosingView.vue';
import { createApp } from 'vue';
import { createRouter, createWebHashHistory } from 'vue-router';
import App from './App.vue';
import FinancialRoot from './FinancialRoot.vue';
import InstitutionalRoot from './InstitutionalRoot.vue';
import SimulationView from './views/SimulationView.vue';
import ProjectsView from './views/ProjectsView.vue';
import ProjectDraftView from './views/ProjectDraftView.vue';
import OverviewView from './views/OverviewView.vue';
import NeedsView from './views/NeedsView.vue';
import AgreementsView from './views/AgreementsView.vue';
import CommitmentsView from './views/CommitmentsView.vue';
import ParticipantsView from './views/ParticipantsView.vue';
import { createLab, labKey } from './composables/lab.ts';
import './style.css';

// Hash routing: no requiere ampliar las rutas HTTP del servidor.
const router = createRouter({ history: createWebHashHistory(), routes: [
  { path: '/', name: 'projects', component: ProjectsView },
  { path: '/nuevo-proyecto', name: 'project-draft', component: ProjectDraftView },
  { path: '/resumen', name: 'overview', component: OverviewView },
  { path: '/participantes', name: 'participants', component: ParticipantsView },
  { path: '/necesidades', component: NeedsView },
  { path: '/acuerdos', component: AgreementsView },
  { path: '/compromisos', component: CommitmentsView },
  { path: '/simulacion', component: SimulationView },
  { path: '/comparacion', component: ComparisonView },
  { path: '/historial', component: HistoryView },
  { path: '/cierre', component: ClosingView },
  { path: '/:pathMatch(.*)*', redirect: '/' },
] });
const institutional=import.meta.env.MODE==='institutional';
const financial=import.meta.env.MODE==='financial';
const app=createApp(financial?FinancialRoot:institutional?InstitutionalRoot:App);
if(!institutional&&!financial)app.provide(labKey,createLab());
if(!financial)app.use(router);
app.mount('#app');
