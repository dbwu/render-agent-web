<script setup lang="ts">
import { ChevronRight, Route } from 'lucide-vue-next'
defineProps<{steps:string[]}>()
</script>

<template>
  <article class="processBlock">
    <h3><Route/>处理过程</h3>
    <div class="processSteps">
      <div v-for="(label,i) in steps" :key="label">
        <small>{{i+1}}</small>{{label}}<ChevronRight v-if="i<steps.length-1"/>
      </div>
    </div>
  </article>
</template>
