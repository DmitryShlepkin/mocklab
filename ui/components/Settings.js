import Modal from './Modal.js';
import Tabs from './Tabs.js';

export default {
  components: { Modal, Tabs },
  props: ['visible', 'historyLimit', 'skipDisplayFor', 'error', 'saving'],
  emits: ['update-history-limit', 'update-skip-display-for', 'close', 'save'],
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
