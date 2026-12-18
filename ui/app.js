import Header from './components/Header.js';
import Sidebar from './components/Sidebar.js';
import Filters from './components/Filters.js';
import List from './components/List.js';
import AddMock from './components/AddMock.js';
import UploadFile from './components/UploadFile.js';
import Settings from './components/Settings.js';
import Slider from './components/Slider.js';

const { createApp, ref, computed, onMounted, onUnmounted } = Vue;

createApp({
  components: {
    HeaderComponent: Header,
    SidebarComponent: Sidebar,
    Filters: Filters,
    List: List,
    AddMock: AddMock,
    UploadFile: UploadFile,
    Settings: Settings,
    Slider: Slider
  },
  setup() {
    const history = ref([]);
    const overlays = ref([]);
    const currentOverlay = ref(null);
    const methodFilter = ref(['ALL']);
    const statusFilter = ref(['ALL']);
    const search = ref('');
    const connected = ref(false);
    const openId = ref(null);
    const toast = ref('');
    const showAddMock = ref(false);
    const addMockEntry = ref(null);
    const addMockContent = ref('');
    const addMockError = ref('');
    const addMockStatus = ref(200);
    const addMockDelay = ref(0);
    const addMockLocations = ref([]);
    const addMockLocation = ref('');
    const loadingMockLocations = ref(false);
    const showUploadFile = ref(false);
    const showSettings = ref(false);
    const settingsHistoryLimit = ref(200);
    const settingsDelay = ref(0);
    const settingsSkipDisplayFor = ref('');
    const settingsMethodFilters = ref('ALL, GET, POST, PUT, DELETE, PATCH');
    const settingsStatusCodeFilters = ref('ALL, 2XX, 400, 401, 404, 5XX');
    const methodFilters = ref(['ALL', 'GET', 'POST', 'PUT', 'DELETE', 'PATCH']);
    const statusCodeFilters = ref(['ALL', '2XX', 400, 401, 404, '5XX']);
    const settingsError = ref('');
    const savingSettings = ref(false);
    const uploadEntry = ref(null);
    const uploadTarget = ref('');
    const uploadSelectedFile = ref(null);
    const uploadError = ref('');
    const uploadingFile = ref(false);
    let locationRequest = 0;
    let toastTimer = null;
    let eventStream = null;

    const serverUrl = computed(() => {
      const currentPort = Number(location.port) || (location.protocol === 'https:' ? 443 : 80);
      const port = currentPort > 3232 ? currentPort - 1 : 3232;
      return `${location.protocol}//${location.hostname}:${port}`;
    });

    const showToast = message => {
      toast.value = message;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.value = ''; }, 2400);
    };

    const fmt = value => {
      if (!value) return '—';
      try {
        return JSON.stringify(value, null, 2);
      } catch {
        return String(value);
      }
    };

    const hasContent = value => value
      && (typeof value === 'object' ? Object.keys(value).length > 0 : Boolean(value));

    const sendEvent = async message => {
      const response = await fetch('/__events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message)
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || 'Event request failed');
      }
      return data;
    };

    const connect = () => {
      eventStream = new EventSource('/__events');
      eventStream.onopen = () => { connected.value = true; };
      eventStream.onmessage = event => {
        const data = JSON.parse(event.data);
        if (data.type === 'reload') {
          window.location.reload();
          return;
        }
        if (data.type === 'snapshot' || data.type === 'state') {
          history.value = data.history;
          currentOverlay.value = data.overlay;
          overlays.value = data.overlays;
        }
      };
      eventStream.onerror = () => {
        connected.value = false;
        eventStream.close();
        setTimeout(connect, 2000);
      };
    };

    const applyOverlay = async overlay => {
      const value = overlay || null;
      try {
        await sendEvent({ type: 'set-overlay', overlay: value });
        showToast(value ? 'Overlay → ' + value : 'Overlay cleared');
      } catch (error) {
        showToast('Overlay update failed: ' + error.message);
      }
    };

    const clearHistory = async () => {
      try {
        await sendEvent({ type: 'clear-history' });
      } catch (error) {
        showToast('History clear failed: ' + error.message);
      }
    };

    const toggleFilter = (selected, value, additive) => {
      if (!additive) return [value];
      if (value === 'ALL') return ['ALL'];
      const next = selected.includes('ALL') ? [] : [...selected];
      const index = next.indexOf(value);
      if (index >= 0) next.splice(index, 1);
      else next.push(value);
      return next.length ? next : ['ALL'];
    };

    const setMethodFilter = selection => {
      methodFilter.value = toggleFilter(methodFilter.value, selection.value, selection.additive);
    };

    const setStatusFilter = selection => {
      statusFilter.value = toggleFilter(statusFilter.value, selection.value, selection.additive);
    };

    const matchesStatusFilter = (status, filter) => {
      if (filter === 'ALL') return true;
      if (/^[1-5]XX$/.test(filter)) {
        return Math.floor(Number(status) / 100) === Number(filter.charAt(0));
      }
      return Number(status) === Number(filter);
    };

    const filteredHistory = computed(() => {
      let entries = history.value;
      if (!methodFilter.value.includes('ALL')) {
        entries = entries.filter(entry => methodFilter.value.includes(entry.method));
      }
      if (!statusFilter.value.includes('ALL')) {
        entries = entries.filter(entry =>
          statusFilter.value.some(filter => matchesStatusFilter(entry.status, filter)));
      }
      const query = search.value.trim().toLowerCase();
      if (query) entries = entries.filter(entry => entry.uri.toLowerCase().includes(query));
      return entries;
    });
    const resetFilters = () => {
      methodFilter.value = ['ALL'];
      statusFilter.value = ['ALL'];
      search.value = '';
    };
    const errorCount = computed(() => history.value.filter(entry => entry.error).length);
    const successCount = computed(() => history.value.filter(entry => !entry.error).length);
    const uniquePaths = computed(() => new Set(history.value.map(entry => entry.uri.split('?')[0])).size);

    const getEndpointExtension = uri => {
      const requestPath = (uri || '').split('?')[0];
      const match = requestPath.match(/\.([a-z0-9]+)$/i);
      return match ? match[1].toLowerCase() : 'json';
    };

    const mockFileVariantLocation = (location, status, delaySeconds) => {
      if (!location) return '';
      const extensionIndex = location.lastIndexOf('.');
      if (extensionIndex < 0) return location;
      const delaySuffix = Number(delaySeconds) > 0 ? '-delay-' + Number(delaySeconds) * 1000 : '';
      const statusSuffix = Number(status) !== 200 ? '-status-' + status : '';
      return location.slice(0, extensionIndex) + delaySuffix + statusSuffix + location.slice(extensionIndex);
    };

    const addMockUri = computed(() => addMockEntry.value ? addMockEntry.value.uri : '');
    const addMockMethod = computed(() => addMockEntry.value ? addMockEntry.value.method : 'GET');
    const addMockPlaceholder = computed(() => getEndpointExtension(addMockUri.value) === 'xml'
      ? '<?xml version="1.0" encoding="UTF-8"?>\n<root>\n  <message>Hello</message>\n</root>'
      : '{\n  "message": "hello"\n}');
    const addMockLocationOptions = computed(() => addMockLocations.value.map(location => ({
      value: location,
      label: mockFileVariantLocation(location, addMockStatus.value, addMockDelay.value)
    })));
    const addMockTarget = computed(() => addMockLocation.value
      ? 'mocks' + mockFileVariantLocation(addMockLocation.value, addMockStatus.value, addMockDelay.value)
      : '');
    const uploadUri = computed(() => uploadEntry.value ? uploadEntry.value.uri : '');
    const uploadMethod = computed(() => uploadEntry.value ? uploadEntry.value.method : 'GET');

    const loadMockLocations = async (entry, requestId) => {
      const data = await sendEvent({
        type: 'mock-locations',
        uri: entry.uri,
        method: entry.method
      });
      if (requestId !== locationRequest) return;
      addMockLocations.value = data.locations;
      addMockLocation.value = data.locations[0] || '';
      if (!data.locations.length) addMockError.value = 'No valid mock locations for this endpoint';
    };

    const openAddMock = async entry => {
      locationRequest += 1;
      const requestId = locationRequest;
      addMockEntry.value = entry;
      addMockError.value = '';
      addMockLocations.value = [];
      addMockLocation.value = '';
      addMockStatus.value = 200;
      addMockDelay.value = 0;
      const seed = entry && entry.responseBody && typeof entry.responseBody === 'object' && entry.status < 400
        ? entry.responseBody
        : {};
      if (getEndpointExtension(entry.uri) === 'xml') {
        addMockContent.value = entry.status < 400 && typeof entry.responseBody === 'string'
          ? entry.responseBody
          : '';
      } else {
        addMockContent.value = JSON.stringify(seed, null, 2);
      }
      loadingMockLocations.value = true;
      showAddMock.value = true;
      showUploadFile.value = false;
      try {
        await loadMockLocations(entry, requestId);
      } catch (error) {
        if (requestId === locationRequest) addMockError.value = 'Failed to load file locations: ' + error.message;
      } finally {
        if (requestId === locationRequest) loadingMockLocations.value = false;
      }
    };

    const closeAddMock = () => {
      locationRequest += 1;
      showAddMock.value = false;
      addMockEntry.value = null;
      addMockError.value = '';
      loadingMockLocations.value = false;
    };

    const updateAddMockDelay = value => {
      const delay = Number(value);
      addMockDelay.value = Number.isFinite(delay)
        ? Math.round(Math.max(0, Math.min(60, delay)))
        : 0;
    };

    const submitAddMock = async () => {
      const status = Number(addMockStatus.value);
      if (!Number.isInteger(status) || status < 100 || status > 599) {
        addMockError.value = 'HTTP status must be an integer from 100 to 599';
        return;
      }
      let content = addMockContent.value;
      if (getEndpointExtension(addMockUri.value) === 'json') {
        try {
          content = JSON.parse(addMockContent.value);
        } catch (error) {
          addMockError.value = 'Invalid JSON: ' + error.message;
          return;
        }
      }
      try {
        const data = await sendEvent({
          type: 'add-mock',
          uri: addMockUri.value,
          method: addMockMethod.value,
          location: addMockLocation.value,
          status,
          delay: addMockDelay.value * 1000,
          content
        });
        showToast('Mock saved → ' + data.path);
        closeAddMock();
      } catch (error) {
        addMockError.value = 'Request failed: ' + error.message;
      }
    };

    const openUploadFile = async entry => {
      locationRequest += 1;
      const requestId = locationRequest;
      uploadEntry.value = entry;
      uploadTarget.value = '';
      uploadSelectedFile.value = null;
      uploadError.value = '';
      uploadingFile.value = false;
      showUploadFile.value = true;
      showAddMock.value = false;
      try {
        const data = await sendEvent({
          type: 'mock-locations',
          uri: entry.uri,
          method: entry.method
        });
        if (requestId === locationRequest && data.locations.length) {
          uploadTarget.value = 'mocks' + data.locations[0];
        }
      } catch (error) {
        if (requestId === locationRequest) uploadError.value = 'Failed to resolve upload path: ' + error.message;
      }
    };

    const closeUploadFile = () => {
      locationRequest += 1;
      showUploadFile.value = false;
      uploadEntry.value = null;
      uploadSelectedFile.value = null;
      uploadError.value = '';
      uploadingFile.value = false;
    };

    const uploadFile = async () => {
      if (!uploadSelectedFile.value || !uploadEntry.value) return;
      uploadingFile.value = true;
      uploadError.value = '';
      try {
        const response = await fetch('/__events/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Mock-Uri': encodeURIComponent(uploadEntry.value.uri),
            'X-Mock-Method': uploadEntry.value.method
          },
          body: uploadSelectedFile.value
        });
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || 'File upload failed');
        showToast('File uploaded → ' + data.path);
        closeUploadFile();
      } catch (error) {
        uploadError.value = 'Upload failed: ' + error.message;
      } finally {
        uploadingFile.value = false;
      }
    };

    const loadSettings = async () => {
      const data = await sendEvent({ type: 'get-config' });
      settingsHistoryLimit.value = data.configuration.historyLimit;
      settingsDelay.value = data.configuration.delay;
      settingsSkipDisplayFor.value = data.configuration.skipDisplayFor.join('\n');
      settingsMethodFilters.value = data.configuration.ui.methodFilters.join(', ');
      settingsStatusCodeFilters.value = data.configuration.ui.statusCodeFilters.join(', ');
      methodFilters.value = data.configuration.ui.methodFilters;
      statusCodeFilters.value = data.configuration.ui.statusCodeFilters;
    };

    const openSettings = async () => {
      showSettings.value = true;
      settingsError.value = '';
      try {
        await loadSettings();
      } catch (error) {
        settingsError.value = 'Failed to load settings: ' + error.message;
      }
    };

    const closeSettings = () => {
      showSettings.value = false;
      settingsError.value = '';
    };

    const updateSettingsDelay = value => {
      const delay = Number(value);
      settingsDelay.value = Number.isFinite(delay)
        ? Math.round(Math.max(0, Math.min(60, delay)))
        : 0;
    };

    const saveSettings = async () => {
      const historyLimit = Number(settingsHistoryLimit.value);
      if (!Number.isInteger(historyLimit) || historyLimit < 100 || historyLimit > 1000) {
        settingsError.value = 'History limit must be an integer from 100 to 1000';
        return;
      }
      const parsedMethodFilters = settingsMethodFilters.value
        .split(/[,\\r\\n]+/).map(value => value.trim().toUpperCase()).filter(Boolean);
      const parsedStatusCodeFilters = settingsStatusCodeFilters.value
        .split(/[,\\r\\n]+/).map(value => value.trim()).filter(Boolean)
        .map(value => {
          const normalized = value.toUpperCase();
          return normalized === 'ALL' || /^[1-5]XX$/.test(normalized)
            ? normalized
            : Number(normalized);
        });
      savingSettings.value = true;
      settingsError.value = '';
      try {
        await sendEvent({
          type: 'save-config',
          configuration: {
            historyLimit,
            delay: settingsDelay.value,
            skipDisplayFor: settingsSkipDisplayFor.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean),
            ui: {
              methodFilters: parsedMethodFilters,
              statusCodeFilters: parsedStatusCodeFilters
            }
          }
        });
        methodFilters.value = parsedMethodFilters;
        statusCodeFilters.value = parsedStatusCodeFilters;
        showToast('Settings saved');
        closeSettings();
      } catch (error) {
        settingsError.value = 'Failed to save settings: ' + error.message;
      } finally {
        savingSettings.value = false;
      }
    };

    onMounted(() => {
      connect();
      loadSettings().catch(error => {
        showToast('Failed to load UI settings: ' + error.message);
      });
    });
    onUnmounted(() => {
      if (eventStream) eventStream.close();
      clearTimeout(toastTimer);
    });

    return {
      history, overlays, currentOverlay, methodFilter, statusFilter, search, connected, openId, toast,
      showAddMock, addMockContent, addMockError, addMockStatus, addMockDelay,
      showSettings, settingsHistoryLimit, settingsDelay, settingsSkipDisplayFor,
      settingsMethodFilters, settingsStatusCodeFilters, settingsError, savingSettings,
      methodFilters, statusCodeFilters,
      addMockLocations, addMockLocation,
      addMockLocationOptions, loadingMockLocations, addMockUri, addMockMethod, addMockTarget,
      addMockPlaceholder, showUploadFile, uploadUri, uploadMethod, uploadTarget, uploadSelectedFile,
      uploadError, uploadingFile,
      serverUrl, filteredHistory, errorCount, successCount, uniquePaths, fmt, hasContent,
      applyOverlay, clearHistory, resetFilters, setMethodFilter, setStatusFilter,
      openAddMock, closeAddMock, submitAddMock,
      updateAddMockDelay, openUploadFile, closeUploadFile, uploadFile,
      openSettings, closeSettings, updateSettingsDelay, saveSettings
    };
  },
  template: `
    <header-component :connected="connected" :server-url="serverUrl"
      @open-settings="openSettings"></header-component>
    <main>
      <sidebar-component :overlays="overlays" :current-overlay="currentOverlay"
        :total="history.length" :error-count="errorCount" :success-count="successCount"
        :unique-paths="uniquePaths" @apply-overlay="applyOverlay"></sidebar-component>
      <div class="log-pane">
        <filters :method-filter="methodFilter" :status-filter="statusFilter" :search="search"
          :method-filters="methodFilters" :status-code-filters="statusCodeFilters"
          @set-method="setMethodFilter" @set-status="setStatusFilter"
          @set-search="search = $event" @reset-filters="resetFilters"
          @clear-history="clearHistory"></filters>
        <list :entries="filteredHistory" :open-id="openId" :fmt="fmt" :has-content="hasContent"
          @toggle-open="openId = openId === $event ? null : $event"
          @open-add-mock="openAddMock" @open-upload-file="openUploadFile"></list>
      </div>
    </main>
    <add-mock :visible="showAddMock" :uri="addMockUri" :method="addMockMethod"
      :target="addMockTarget" :content="addMockContent" :error="addMockError"
      :status="addMockStatus" :delay="addMockDelay"
      :locations="addMockLocationOptions" :selected-location="addMockLocation"
      :loading="loadingMockLocations" :placeholder="addMockPlaceholder"
      @update-content="addMockContent = $event" @update-status="addMockStatus = Number($event)"
      @update-delay="updateAddMockDelay"
      @update-location="addMockLocation = $event" @close="closeAddMock" @submit="submitAddMock"></add-mock>
    <upload-file :visible="showUploadFile" :uri="uploadUri" :method="uploadMethod"
      :target="uploadTarget" :file="uploadSelectedFile" :error="uploadError" :uploading="uploadingFile"
      @select-file="uploadSelectedFile = $event" @close="closeUploadFile" @upload="uploadFile"></upload-file>
    <settings :visible="showSettings" :history-limit="settingsHistoryLimit" :delay="settingsDelay"
      :skip-display-for="settingsSkipDisplayFor" :method-filters="settingsMethodFilters"
      :status-code-filters="settingsStatusCodeFilters" :error="settingsError" :saving="savingSettings"
      @update-history-limit="settingsHistoryLimit = $event"
      @update-delay="updateSettingsDelay"
      @update-skip-display-for="settingsSkipDisplayFor = $event"
      @update-method-filters="settingsMethodFilters = $event"
      @update-status-code-filters="settingsStatusCodeFilters = $event"
      @close="closeSettings" @save="saveSettings"></settings>
    <div v-if="toast" class="toast">{{ toast }}</div>
  `
}).mount('#app');
