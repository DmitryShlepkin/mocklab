export default {
  props: ['methodFilter', 'statusFilter', 'search', 'methodFilters', 'statusCodeFilters'],
  emits: ['set-method', 'set-status', 'set-search', 'reset-filters', 'clear-history'],
  template: `
    <div class="log-bar">
      <input class="search" :value="search" @input="$emit('set-search', $event.target.value)"
        placeholder="filter path…" />
      <div class="fbtns filter-group" role="group" aria-label="Method filters">
        <button v-for="method in methodFilters" :key="method"
          class="fbtn" :class="{ on: methodFilter.includes(method) }"
          @click="$emit('set-method', {
            value: method,
            additive: $event.metaKey || $event.ctrlKey
          })">{{ method }}</button>
      </div>
      <div class="fbtns filter-group status-filters" role="group" aria-label="Response status filters">
        <button v-for="status in statusCodeFilters" :key="status"
          class="fbtn" :class="{ on: statusFilter.includes(String(status)) }"
          @click="$emit('set-status', {
            value: String(status),
            additive: $event.metaKey || $event.ctrlKey
          })">{{ status }}</button>
      </div>
      <button class="btn-action" @click="$emit('reset-filters')" title="Reset all filters">RESET</button>
      <button class="btn-action btn-clear" @click="$emit('clear-history')" title="Clear request history">CLEAR</button>
    </div>
  `
};
