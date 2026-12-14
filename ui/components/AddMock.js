import Slider from './Slider.js';

export default {
  components: { Slider },
  props: [
    'visible', 'uri', 'method', 'target', 'content', 'error', 'status',
    'delay', 'locations', 'selectedLocation', 'loading', 'placeholder'
  ],
  emits: ['update-content', 'update-status', 'update-delay', 'update-location', 'close', 'submit'],
  template: `
    <div v-if="visible" class="modal-backdrop" @click.self="$emit('close')">
      <div class="modal">
        <div class="modal-head">
          <span class="modal-title">ADD MOCK</span>
          <button class="modal-close" @click="$emit('close')" title="Close">✕</button>
        </div>
        <div class="modal-body">
          <div class="modal-meta">
            <div class="modal-meta-row">
              <span class="badge" :class="'b-' + method">{{ method }}</span>
              <span class="modal-uri" :title="uri">{{ uri }}</span>
            </div>
            <div class="modal-dest">→ <b>{{ target }}</b></div>
          </div>
          <textarea class="modal-input" :class="{ invalid: error }" :value="content"
            @input="$emit('update-content', $event.target.value)" spellcheck="false"
            :placeholder="placeholder"></textarea>
          <div class="modal-field">
            <label class="modal-label" for="mock-location">FILE LOCATION</label>
            <select id="mock-location" class="modal-select" :value="selectedLocation"
              :disabled="loading || !locations.length"
              @change="$emit('update-location', $event.target.value)">
              <option v-if="loading" value="">Loading locations...</option>
              <option v-for="location in locations" :key="location.value" :value="location.value">
                {{ location.label }}
              </option>
            </select>
          </div>
          <div class="modal-field">
            <label class="modal-label" for="mock-status">HTTP STATUS</label>
            <div class="status-control">
              <input id="mock-status" class="status-input" type="number" min="100" max="599"
                step="1" :value="status" @input="$emit('update-status', $event.target.value)">
              <div class="status-presets">
                <button v-for="code in [200, 201, 204, 400, 401, 403, 404, 500, 502]"
                  :key="code" class="status-preset" :class="{ selected: Number(status) === code }"
                  @click="$emit('update-status', code)">{{ code }}</button>
              </div>
            </div>
          </div>
          <div class="modal-field">
            <label class="modal-label" for="mock-delay">DELAY (SECONDS)</label>
            <div class="delay-control">
              <slider :model-value="delay" :min="0" :max="60" :step="1" :show-value="false"
                aria-label="Delay in seconds"
                @update:model-value="$emit('update-delay', $event)"></slider>
              <input id="mock-delay" class="status-input" type="number" min="0" max="60" step="1"
                :value="delay" @input="$emit('update-delay', $event.target.value)">
            </div>
          </div>
          <div v-if="error" class="modal-error">{{ error }}</div>
        </div>
        <div class="modal-actions">
          <button class="modal-btn modal-btn-ghost" @click="$emit('close')">Cancel</button>
          <button class="modal-btn modal-btn-go" :disabled="loading || !locations.length"
            @click="$emit('submit')">Save Mock</button>
        </div>
      </div>
    </div>
  `
};
