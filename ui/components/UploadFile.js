export default {
  props: ['visible', 'uri', 'method', 'target', 'file', 'error', 'uploading'],
  emits: ['select-file', 'close', 'upload'],
  template: `
    <div v-if="visible" class="modal-backdrop" @click.self="$emit('close')">
      <div class="modal upload-modal">
        <div class="modal-head">
          <span class="modal-title">UPLOAD MOCK FILE</span>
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
          <label class="file-picker">
            <input type="file" @change="$emit('select-file', $event.target.files[0] || null)">
            <span class="modal-btn modal-btn-ghost">Choose File</span>
            <span class="file-name">{{ file ? file.name : 'No file selected' }}</span>
          </label>
          <div v-if="error" class="modal-error">{{ error }}</div>
        </div>
        <div class="modal-actions">
          <button class="modal-btn modal-btn-ghost" @click="$emit('close')">Cancel</button>
          <button class="modal-btn modal-btn-go" :disabled="!file || uploading"
            @click="$emit('upload')">{{ uploading ? 'Uploading...' : 'Upload File' }}</button>
        </div>
      </div>
    </div>
  `
};
