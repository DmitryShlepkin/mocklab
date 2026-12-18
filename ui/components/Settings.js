import Modal from './Modal.js';
import Tabs from './Tabs.js';
import Slider from './Slider.js';

export default {
  components: { Modal, Tabs, Slider },
  props: ['visible', 'historyLimit', 'delay', 'skipDisplayFor', 'error', 'saving'],
  emits: ['update-history-limit', 'update-delay', 'update-skip-display-for', 'close', 'save'],
  data() {
    return { tabs: ['Settings'], activeTab: 'Settings' };
  },
  template: `
    <modal :visible="visible" title="SETTINGS" @close="$emit('close')">
      <tabs :tabs="tabs" :active-tab="activeTab" @change="activeTab = $event">
        <div v-if="activeTab === 'Settings'" class="settings-form">
          <label for="settings-history-limit">History limit</label>
          <input id="settings-history-limit" type="number" min="100" max="1000" step="1"
            :value="historyLimit" @input="$emit('update-history-limit', $event.target.value)">
          <label for="settings-delay">Delay (seconds)</label>
          <div class="delay-control">
            <slider :model-value="delay" :min="0" :max="60" :step="1" :show-value="false"
              aria-label="Global response delay"
              @update:model-value="$emit('update-delay', $event)"></slider>
            <input id="settings-delay" type="number" min="0" max="60" step="1"
              :value="delay" @input="$emit('update-delay', $event.target.value)">
          </div>
          <label for="settings-skip-display">Skip display for</label>
          <textarea id="settings-skip-display" rows="6" :value="skipDisplayFor"
            @input="$emit('update-skip-display-for', $event.target.value)"
            placeholder="/favicon.ico&#10;/health"></textarea>
        </div>
      </tabs>
      <div v-if="error" class="modal-error">{{ error }}</div>
      <template #actions>
        <button class="modal-btn modal-btn-ghost" @click="$emit('close')">Cancel</button>
        <button class="modal-btn modal-btn-go" :disabled="saving" @click="$emit('save')">
          {{ saving ? 'Saving…' : 'Save' }}
        </button>
      </template>
    </modal>
  `
};
