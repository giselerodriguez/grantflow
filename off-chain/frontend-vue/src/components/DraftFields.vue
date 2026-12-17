<script setup lang="ts">
import DraftMoneyField from './DraftMoneyField.vue';
import { displayDraftAmount, centavosToPesos } from '../api/draft-presentation.ts';
import type { Obj } from '../api/contracts.ts';
import { blankRecord, childRecord, rowList, fieldId } from '../api/draft-form.ts';
import type { DraftField, DraftIssue } from '../api/draft-form.ts';
const props=defineProps<{fields:DraftField[];data:Obj;prefix:string;readonly?:boolean;issue?:DraftIssue|null;denomination:Obj;pesos:boolean}>();
const emit=defineEmits<{change:[]}>();
function path(key:string){return `${props.prefix}.${key}`;}
function value(key:string){return String(props.data[key]??'');}
function updateValue(key:string,value:string){props.data[key]=value;emit('change');}
function update(key:string,event:Event){updateValue(key,(event.target as HTMLInputElement|HTMLSelectElement).value);}
function readValue(f:DraftField){
  const raw=value(f.key);
  if(f.kind==='choice')return f.options.find(o=>o.value===raw)?.label??raw;
  if(f.money && centavosToPesos(raw)!==null)return displayDraftAmount(raw,props.denomination);
  return raw;
}
function updateId(key:string,index:number,event:Event){rowList(props.data[key])[index]=(event.target as HTMLInputElement).value;emit('change');}
function add(f:DraftField){if(f.kind!=='rows'&&f.kind!=='ids')return;const list=rowList(props.data[f.key]);if(list.length>=f.max)return;list.push(f.kind==='rows'?blankRecord(f.fields):'');emit('change');}
function remove(key:string,index:number){rowList(props.data[key]).splice(index,1);emit('change');}
function invalid(p:string){return props.issue?.path===p;}
function described(p:string){return invalid(p)?`${fieldId(p)}-error`:undefined;}
</script>
<template>
  <div class="grid gap-4 min-w-0">
    <template v-for="f in fields" :key="f.key">
      <fieldset v-if="f.kind==='group'" class="panel p-3 min-w-0" :id="fieldId(path(f.key))" tabindex="-1" :aria-describedby="described(path(f.key))">
        <legend class="font-semibold text-sm px-1">{{ f.label }}</legend>
        <p v-if="invalid(path(f.key))" :id="described(path(f.key))" class="notice notice-error text-sm mb-2">{{ issue?.message }}</p>
        <DraftFields :fields="f.fields" :data="childRecord(data[f.key])" :prefix="path(f.key)" :readonly="readonly" :issue="issue" :denomination="denomination" :pesos="pesos" @change="emit('change')" />
      </fieldset>
      <fieldset v-else-if="f.kind==='rows'||f.kind==='ids'" class="panel p-3 min-w-0" :id="fieldId(path(f.key))" tabindex="-1" :aria-describedby="described(path(f.key))">
        <legend class="font-semibold text-sm px-1">{{ f.label }}</legend>
        <p class="muted text-xs mb-2">{{ rowList(data[f.key]).length }} / {{ f.max }}</p>
        <p v-if="invalid(path(f.key))" :id="described(path(f.key))" class="notice notice-error text-sm mb-2">{{ issue?.message }}</p>
        <p v-if="!rowList(data[f.key]).length" class="muted text-sm">Sin filas declaradas.</p>
        <div v-for="(row,index) in rowList(data[f.key])" :key="index" class="panel p-3 mb-3 min-w-0" :id="f.kind==='rows'?fieldId(`${path(f.key)}[${index}]`):undefined" :tabindex="f.kind==='rows'?-1:undefined" :aria-describedby="f.kind==='rows'?described(`${path(f.key)}[${index}]`):undefined">
          <div class="flex items-center justify-between gap-2 flex-wrap mb-2"><p class="font-medium text-sm">Fila {{ index+1 }}</p><button v-if="!readonly" type="button" class="button-secondary" :aria-label="`Quitar ${f.label}, fila ${index+1}`" @click="remove(f.key,index)">Quitar</button></div>
          <p v-if="f.kind==='rows'&&invalid(`${path(f.key)}[${index}]`)" :id="described(`${path(f.key)}[${index}]`)" class="notice notice-error text-sm">{{ issue?.message }}</p>
          <DraftFields v-if="f.kind==='rows'" :fields="f.fields" :data="childRecord(row)" :prefix="`${path(f.key)}[${index}]`" :readonly="readonly" :issue="issue" :denomination="denomination" :pesos="pesos" @change="emit('change')" />
          <template v-else>
            <p v-if="readonly" class="break-anywhere">{{ row }}</p>
            <template v-else><label class="field-label" :for="fieldId(`${path(f.key)}[${index}]`)">ID de actor o parte</label><input :id="fieldId(`${path(f.key)}[${index}]`)" :value="String(row)" class="field w-full" maxlength="128" :aria-invalid="invalid(`${path(f.key)}[${index}]`)" :aria-describedby="described(`${path(f.key)}[${index}]`)" @input="updateId(f.key,index,$event)" /></template>
            <p v-if="invalid(`${path(f.key)}[${index}]`)" :id="described(`${path(f.key)}[${index}]`)" class="notice notice-error text-sm mt-1">{{ issue?.message }}</p>
          </template>
        </div>
        <button v-if="!readonly" type="button" class="button-secondary mt-2" :disabled="rowList(data[f.key]).length>=f.max" @click="add(f)">Añadir fila · {{ f.label }}</button>
      </fieldset>
      <div v-else class="min-w-0">
        <label v-if="!readonly" class="field-label" :for="fieldId(path(f.key))">{{ f.label }}</label><p v-else class="field-label">{{ f.label }}</p>
        <p v-if="readonly" class="break-anywhere text-sm">{{ readValue(f) }}</p>
        <select v-else-if="f.kind==='choice'" :id="fieldId(path(f.key))" :value="value(f.key)" class="field w-full" :aria-invalid="invalid(path(f.key))" :aria-describedby="described(path(f.key))" @change="update(f.key,$event)"><option value="" disabled>Elegí una opción</option><option v-for="o in f.options" :key="o.value" :value="o.value">{{ o.label }}</option></select>
        <DraftMoneyField v-else-if="f.money" :id="fieldId(path(f.key))" :owner="data"
          :model-value="value(f.key)" :pesos="pesos" :unit="String(denomination.unitId??'')"
          :invalid="invalid(path(f.key))" :described="described(path(f.key))" @update="updateValue(f.key,$event)" />
        <input v-else :list="f.reference ? `draft-ref-${f.reference}` : undefined" :id="fieldId(path(f.key))" :value="value(f.key)" class="field w-full" :type="f.kind==='datetime-local'?'datetime-local':'text'" :inputmode="f.kind==='quantity'?'numeric':'text'" :maxlength="f.kind==='quantity'?78:128" :aria-invalid="invalid(path(f.key))" :aria-describedby="described(path(f.key))" @input="update(f.key,$event)" />
        <p v-if="f.reference&&!readonly" class="muted text-xs mt-1">
          {{ f.reference==='categories' ? 'Elegí una categoría sugerida o ingresá una nueva.' : 'Elegí una referencia declarada. Si fue renombrada o eliminada, actualizá este campo.' }}
        </p>
        <p v-if="f.help&&!readonly" class="muted text-xs mt-1">{{ f.help }}</p>
        <p v-if="invalid(path(f.key))" :id="described(path(f.key))" class="notice notice-error text-sm mt-1">{{ issue?.message }}</p>
      </div>
    </template>
  </div>
</template>
