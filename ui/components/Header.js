export default {
  props: ['connected', 'serverUrl'],
  emits: ['open-settings'],
  template: `
    <header>
      <div class="logo"><div class="logo-dot"></div>MOCKLAB</div>
      <div class="conn-dot" :class="{ off: !connected }" :title="connected ? 'Live' : 'Reconnecting…'"></div>
      <div class="header-sep"></div>
      <button class="settings-button" @click="$emit('open-settings')" title="Settings" aria-label="Settings">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M19.14 12.94c.04-.31.06-.62.06-.94s-.02-.63-.07-.94l2.03-1.58a.5.5 0 0 0 .12-.61l-1.92-3.32a.5.5 0 0 0-.57-.2l-2.39.96a7.3 7.3 0 0 0-1.62-.93l-.36-2.53a.5.5 0 0 0-.48-.4h-3.84a.5.5 0 0 0-.48.4L9.24 5.38c-.59.24-1.12.55-1.62.93l-2.39-.96a.5.5 0 0 0-.57.2L2.74 8.87a.5.5 0 0 0 .12.61l2.03 1.58c-.04.31-.06.62-.06.94s.02.63.07.94l-2.03 1.58a.5.5 0 0 0-.12.61l1.92 3.32a.5.5 0 0 0 .57.2l2.39-.96c.5.38 1.03.69 1.62.93l.36 2.53a.5.5 0 0 0 .48.4h3.84a.5.5 0 0 0 .48-.4l.36-2.53c.59-.24 1.12-.55 1.62-.93l2.39.96a.5.5 0 0 0 .57-.2l1.92-3.32a.5.5 0 0 0-.12-.61zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/>
        </svg>
      </button>
      <a class="mocklab-link" :href="serverUrl" target="_blank">↗ mocklab :{{ serverUrl.split(':').pop() }}</a>
    </header>
  `
};
