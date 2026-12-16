export default {
  props: ['tabs', 'activeTab'],
  emits: ['change'],
  template: `
    <div class="tabs">
      <div class="tab-list" role="tablist">
        <button v-for="tab in tabs" :key="tab" class="tab-button"
          :class="{ active: activeTab === tab }" role="tab"
          :aria-selected="activeTab === tab" @click="$emit('change', tab)">{{ tab }}</button>
      </div>
      <div class="tab-panel" role="tabpanel"><slot></slot></div>
    </div>
  `
};
