export default {
  props: ['visible', 'title'],
  emits: ['close'],
  template: `
    <div v-if="visible" class="modal-backdrop" @click.self="$emit('close')">
      <div class="modal">
        <div class="modal-head">
          <span class="modal-title">{{ title }}</span>
          <button class="modal-close" @click="$emit('close')" title="Close">✕</button>
        </div>
        <div class="modal-body"><slot></slot></div>
        <div class="modal-actions"><slot name="actions"></slot></div>
      </div>
    </div>
  `
};
