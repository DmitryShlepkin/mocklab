export default {
  props: {
    modelValue: { type: Number, default: 50 },
    min: { type: Number, default: 0 },
    max: { type: Number, default: 100 },
    step: { type: Number, default: 1 },
    label: { type: String, default: '' },
    ariaLabel: { type: String, default: '' },
    disabled: { type: Boolean, default: false },
    showValue: { type: Boolean, default: true }
  },
  emits: ['update:modelValue', 'change'],
  computed: {
    progress() {
      const range = this.max - this.min;
      if (range <= 0) return 0;
      return Math.max(0, Math.min(100, ((this.modelValue - this.min) / range) * 100));
    }
  },
  methods: {
    updateValue(event) {
      this.$emit('update:modelValue', Number(event.target.value));
    },
    emitChange(event) {
      this.$emit('change', Number(event.target.value));
    }
  },
  template: `
    <div class="slider-control" :class="{ disabled }">
      <div v-if="label || showValue" class="slider-heading">
        <span v-if="label" class="slider-label">{{ label }}</span>
        <output v-if="showValue" class="slider-value">{{ modelValue }}</output>
      </div>
      <input class="slider-input" type="range" :min="min" :max="max" :step="step"
        :value="modelValue" :disabled="disabled" :style="{ '--slider-progress': progress + '%' }"
        :aria-label="ariaLabel || label || 'Slider'" @input="updateValue" @change="emitChange">
    </div>
  `
};
