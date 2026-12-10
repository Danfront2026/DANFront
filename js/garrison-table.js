/**
 * Garrison Database Table Module
 * Handles cascading dropdowns (Eyalet > Sancak > Garrison),
 * view switching (Raw / Categorized), and data display.
 */

class GarrisonTable {
    constructor() {
        this.currentView = 'raw'; // 'raw' or 'categorized'
        this.currentData = null;
        this.filteredData = null;
        this.currentGarrisonKey = null;
        this.currentGarrisonName = null;
        
        // DOM elements
        this.eyaletSelect = null;
        this.sancakSelect = null;
        this.garrisonSelect = null;
        this.sancakGroup = null;
        this.searchInput = null;
        this.tableContainer = null;
        this.loadingIndicator = null;
        this.resultsCount = null;
        this.errorMessage = null;
        this.downloadButton = null;
        this.viewToggleRaw = null;
        this.viewToggleCat = null;
        this.infoBadge = null;
        
        this.init();
    }
    
    init() {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.setup());
        } else {
            this.setup();
        }
    }
    
    setup() {
        // Get DOM elements
        this.eyaletSelect = document.getElementById('eyalet-select');
        this.sancakSelect = document.getElementById('sancak-select');
        this.garrisonSelect = document.getElementById('garrison-select');
        this.sancakGroup = document.getElementById('sancak-group');
        this.searchInput = document.getElementById('garrison-search');
        this.tableContainer = document.getElementById('garrison-table-container');
        this.loadingIndicator = document.getElementById('garrison-loading');
        this.resultsCount = document.getElementById('garrison-results-count');
        this.errorMessage = document.getElementById('garrison-error');
        this.downloadButton = document.getElementById('download-excel');
        this.viewToggleRaw = document.getElementById('btn-view-raw');
        this.viewToggleCat = document.getElementById('btn-view-categorized');
        this.infoBadge = document.getElementById('db-info-text');
        
        if (!this.eyaletSelect || !this.garrisonSelect || !this.tableContainer) {
            console.error('Required DOM elements not found for database page');
            return;
        }
        
        // View toggle
        if (this.viewToggleRaw) {
            this.viewToggleRaw.addEventListener('click', () => this.switchView('raw'));
        }
        if (this.viewToggleCat) {
            this.viewToggleCat.addEventListener('click', () => this.switchView('categorized'));
        }

        // Cascading dropdown events
        this.eyaletSelect.addEventListener('change', () => this.onEyaletChange());
        if (this.sancakSelect) {
            this.sancakSelect.addEventListener('change', () => this.onSancakChange());
        }
        this.garrisonSelect.addEventListener('change', () => this.onGarrisonChange());

        // Search
            this.setupSearch();

        // Download
            this.setupDownloadButton();
        
        // Language change listener
        document.addEventListener('languageChanged', () => {
            this.updateSearchPlaceholder();
            this.updateDownloadButtonText();
            this.updateInfoBadge();
            this.updateResultsCount();
            if (this.currentView === 'categorized' && this.currentData) this.renderTable();
        });

        // Initialize the view FIRST (populate dropdowns before URL handling)
        this.populateEyalets();
        this.updateInfoBadge();
        this.updateSearchPlaceholder();

        // THEN check URL parameters (so dropdowns are populated for auto-select)
        this.handleUrlParameters();
    }

    // =========================================================================
    // View Switching
    // =========================================================================

    switchView(view) {
        if (this.currentView === view) return;
        this.currentView = view;

        // Update toggle buttons
        if (this.viewToggleRaw) {
            this.viewToggleRaw.classList.toggle('active', view === 'raw');
        }
        if (this.viewToggleCat) {
            this.viewToggleCat.classList.toggle('active', view === 'categorized');
        }

        // Show/hide sancak dropdown
        if (this.sancakGroup) {
            this.sancakGroup.style.display = (view === 'raw') ? '' : 'none';
        }

        // Reset selections
        this.clearTable();
        this.populateEyalets();
        this.updateInfoBadge();
    }

    getMetadata() {
        if (this.currentView === 'raw') {
            return (typeof GARRISON_METADATA_RAW !== 'undefined') ? GARRISON_METADATA_RAW : null;
        }
        return (typeof GARRISON_METADATA_CATEGORIZED !== 'undefined') ? GARRISON_METADATA_CATEGORIZED : null;
    }

    getDataStore() {
        if (this.currentView === 'raw') {
            return (typeof GARRISON_DATA_RAW !== 'undefined') ? GARRISON_DATA_RAW : {};
        }
        return (typeof GARRISON_DATA_CATEGORIZED !== 'undefined') ? GARRISON_DATA_CATEGORIZED : {};
    }

    // =========================================================================
    // Cascading Dropdowns
    // =========================================================================

    populateEyalets() {
        const meta = this.getMetadata();
        if (!meta || !meta.eyalets) return;

        const lang = localStorage.getItem('siteLanguage') || 'en';
        const placeholder = lang === 'tr' ? '-- Eyalet Seçin --' : '-- Select Province --';

        this.eyaletSelect.innerHTML = `<option value="">${placeholder}</option>`;
        meta.eyalets.forEach(eyalet => {
            const opt = document.createElement('option');
            opt.value = eyalet.name;
            opt.textContent = eyalet.name;
            this.eyaletSelect.appendChild(opt);
        });

        // Reset downstream
        this.resetSancakSelect();
        this.resetGarrisonSelect();
    }

    onEyaletChange() {
        const eyaletName = this.eyaletSelect.value;
        this.clearTable();

        if (!eyaletName) {
            this.resetSancakSelect();
            this.resetGarrisonSelect();
                return;
            }
            
        if (this.currentView === 'raw') {
            this.populateSancaks(eyaletName);
        } else {
            // Categorized: skip sancak, go straight to garrisons
            this.resetSancakSelect();
            this.populateGarrisons_Categorized(eyaletName);
        }
    }

    populateSancaks(eyaletName) {
        const meta = this.getMetadata();
        if (!meta) return;

        const eyalet = meta.eyalets.find(e => e.name === eyaletName);
        if (!eyalet) return;

        const lang = localStorage.getItem('siteLanguage') || 'en';
        const placeholder = lang === 'tr' ? '-- Sancak Seçin --' : '-- Select Sancak --';

        this.sancakSelect.innerHTML = `<option value="">${placeholder}</option>`;

        // If there are sancaks, list them
        if (eyalet.sancaks && eyalet.sancaks.length > 0) {
            eyalet.sancaks.forEach(sancak => {
                const opt = document.createElement('option');
                opt.value = sancak.name;
                opt.textContent = sancak.name;
                this.sancakSelect.appendChild(opt);
            });
        }

        // If there are top-level garrisons (without sancak), add a special option
        if (eyalet.garrisons && eyalet.garrisons.length > 0) {
            if (eyalet.sancaks && eyalet.sancaks.length > 0) {
                // Separator
                const sep = document.createElement('option');
                sep.disabled = true;
                sep.textContent = '\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500';
                this.sancakSelect.appendChild(sep);
            }
            const opt = document.createElement('option');
            opt.value = '__top_level__';
            const topLabel = lang === 'tr' ? '(Doğrudan Garnizonlar)' : '(Direct Garrisons)';
            opt.textContent = topLabel;
            this.sancakSelect.appendChild(opt);
        }

        this.sancakSelect.disabled = false;
        this.resetGarrisonSelect();
    }

    onSancakChange() {
        const sancakName = this.sancakSelect.value;
        const eyaletName = this.eyaletSelect.value;
        this.clearTable();

        if (!sancakName || !eyaletName) {
            this.resetGarrisonSelect();
            return;
        }

        this.populateGarrisons_Raw(eyaletName, sancakName);
    }

    populateGarrisons_Raw(eyaletName, sancakName) {
        const meta = this.getMetadata();
        if (!meta) return;

        const eyalet = meta.eyalets.find(e => e.name === eyaletName);
        if (!eyalet) return;

        const lang = localStorage.getItem('siteLanguage') || 'en';
        const placeholder = lang === 'tr' ? '-- Garnizon Seçin --' : '-- Select Garrison --';

        this.garrisonSelect.innerHTML = `<option value="">${placeholder}</option>`;

        let garrisons = [];
        if (sancakName === '__top_level__') {
            garrisons = eyalet.garrisons || [];
        } else {
            const sancak = (eyalet.sancaks || []).find(s => s.name === sancakName);
            if (sancak) garrisons = sancak.garrisons || [];
        }

        garrisons.forEach(g => {
            const opt = document.createElement('option');
            opt.value = g.data_key;
            opt.textContent = g.garrison_name;
            opt.dataset.garrisonName = g.garrison_name;
            this.garrisonSelect.appendChild(opt);
        });

        this.garrisonSelect.disabled = garrisons.length === 0;
    }

    populateGarrisons_Categorized(eyaletName) {
        const meta = this.getMetadata();
        if (!meta) return;

        const eyalet = meta.eyalets.find(e => e.name === eyaletName);
        if (!eyalet) return;

        const lang = localStorage.getItem('siteLanguage') || 'en';
        const placeholder = lang === 'tr' ? '-- Garnizon Seçin --' : '-- Select Garrison --';

        this.garrisonSelect.innerHTML = `<option value="">${placeholder}</option>`;

        const garrisons = eyalet.garrisons || [];
        garrisons.forEach(g => {
            const opt = document.createElement('option');
            opt.value = g.data_key;
            opt.textContent = g.garrison_name;
            opt.dataset.garrisonName = g.garrison_name;
            this.garrisonSelect.appendChild(opt);
            });
            
        this.garrisonSelect.disabled = garrisons.length === 0;
    }

    onGarrisonChange() {
        const dataKey = this.garrisonSelect.value;
        if (!dataKey) {
            this.clearTable();
            return;
        }

        const selectedOption = this.garrisonSelect.options[this.garrisonSelect.selectedIndex];
        this.currentGarrisonName = selectedOption.dataset.garrisonName || dataKey;
        this.currentGarrisonKey = dataKey;

        this.loadGarrisonData(dataKey);
    }

    resetSancakSelect() {
        if (!this.sancakSelect) return;
        const lang = localStorage.getItem('siteLanguage') || 'en';
        const placeholder = lang === 'tr' ? '-- Sancak Seçin --' : '-- Select Sancak --';
        this.sancakSelect.innerHTML = `<option value="">${placeholder}</option>`;
        this.sancakSelect.disabled = true;
    }

    resetGarrisonSelect() {
        if (!this.garrisonSelect) return;
        const lang = localStorage.getItem('siteLanguage') || 'en';
        const placeholder = lang === 'tr' ? '-- Garnizon Seçin --' : '-- Select Garrison --';
        this.garrisonSelect.innerHTML = `<option value="">${placeholder}</option>`;
        this.garrisonSelect.disabled = true;
    }

    // =========================================================================
    // Data Loading
    // =========================================================================

    loadGarrisonData(dataKey) {
        this.showLoading(true);
        this.hideError();

        // Enable search + download
        if (this.searchInput) this.searchInput.disabled = false;
        if (this.downloadButton) this.downloadButton.disabled = false;

        const store = this.getDataStore();
        if (store && store[dataKey]) {
            const data = store[dataKey];
            this.currentData = data;
            this.filteredData = data.data;
            this.renderTable();
            this.updateResultsCount();
            this.showLoading(false);
            } else {
            this.showError('Garrison data not found: ' + dataKey);
            this.showLoading(false);
            if (this.searchInput) this.searchInput.disabled = true;
            if (this.downloadButton) this.downloadButton.disabled = true;
        }
    }

    // =========================================================================
    // Table Rendering
    // =========================================================================

    // Drops auto-generated placeholder columns (e.g. "Column_3", "Column_4")
    // that came from blank trailing columns in the source spreadsheet and
    // contain no data for any row currently being shown. "Column_0" is kept,
    // since it's used as the (renamed) category label column.
    getVisibleHeaders(headers, data) {
        return headers.filter(header => {
            if (!/^Column_\d+$/i.test(header) || header === 'Column_0') return true;
            return data.some(row => {
                const value = row[header];
                return value !== null && value !== undefined && String(value).trim() !== '';
            });
        });
    }

    renderTable() {
        if (!this.currentData || !this.filteredData || !this.tableContainer) return;

        const data = this.filteredData;
        if (data.length === 0) {
            this.tableContainer.innerHTML = '<p class="no-data">No data available for this garrison.</p>';
            return;
            }

        // Use headers from the data, dropping empty auto-generated placeholder columns
        const headers = this.getVisibleHeaders(this.currentData.headers || Object.keys(data[0]), data);

        // Build table
        let html = '<div class="table-wrapper"><table class="garrison-table"><thead><tr>';

        // Render headers
        headers.forEach(header => {
            let displayHeader = header;
            if (header === 'Column_0' || header === 'Branch' || header === 'Category') {
                const lang = localStorage.getItem('siteLanguage') || 'en';
                displayHeader = lang === 'tr' ? 'Kategori' : 'Category';
            }
            // Clean .0 from header names
            displayHeader = String(displayHeader).replace(/\.0$/, '');
            html += `<th>${this.escapeHtml(displayHeader)}</th>`;
        });

        html += '</tr></thead><tbody>';

        // Render data rows
        data.forEach(row => {
            html += '<tr>';
            headers.forEach(header => {
                const value = row[header];
                let displayValue = value !== null && value !== undefined ? String(value) : '';
                displayValue = displayValue.replace(/\.0$/, '');
                html += `<td>${this.escapeHtml(displayValue)}</td>`;
            });
            html += '</tr>';
        });

        html += '</tbody></table></div>';
        if (this.currentView === 'categorized') html += this.compositionHtml();
        this.tableContainer.innerHTML = html;
        if (this.currentView === 'categorized') this.bindComposition();
    }

    // =========================================================================
    // Composition (categorized view): share of each category in the yearly
    // total, as a percentage table and a pie chart for one selected year.
    // Always computed from the full garrison data, not the search-filtered rows.
    // =========================================================================

    static get CATEGORY_INFO() {
        return {
            Infantry:  { tr: 'Piyade',   color: '#4e79a7' },
            Cavalry:   { tr: 'Süvari',   color: '#e15759' },
            Gunner:    { tr: 'Topçu',    color: '#f28e2b' },
            Auxiliary: { tr: 'Yardımcı', color: '#59a14f' },
            Servant:   { tr: 'Hizmetli', color: '#b07aa1' }
        };
    }

    // Spelling variants in the source sheets -> one canonical name.
    // Combined groups (counts the source does not split, e.g. "Infantry+Gunner")
    // keep their parts in a fixed order so "Gunner+Infantry" = "Infantry + Gunner".
    normalizeCategory(label) {
        const MAP = { infantry: 'Infantry', cavalry: 'Cavalry', gunner: 'Gunner', 'gu ner': 'Gunner', 'topçu': 'Gunner',
                      artillery: 'Gunner', auxiliary: 'Auxiliary', auxillary: 'Auxiliary', servant: 'Servant', servants: 'Servant' };
        const order = Object.keys(GarrisonTable.CATEGORY_INFO);
        const rank = c => (order.indexOf(c) === -1 ? 99 : order.indexOf(c));
        const parts = String(label || '').split('+').map(p => MAP[p.trim().toLowerCase()] || p.trim()).filter(Boolean);
        return Array.from(new Set(parts)).sort((a, b) => rank(a) - rank(b)).join(' + ');
    }

    categoryLabel(cat, lang) {
        if (lang !== 'tr') return cat;
        const info = GarrisonTable.CATEGORY_INFO;
        return cat.split(' + ').map(c => (info[c] ? info[c].tr : c)).join(' + ');
    }

    categoryColor(cat, mixedIndex) {
        const info = GarrisonTable.CATEGORY_INFO[cat];
        if (info) return info.color;
        const greys = ['#9d9d9d', '#bab0ac', '#79706e', '#d4cfcc'];
        return greys[mixedIndex % greys.length];
    }

    computeComposition() {
        const data = this.currentData && this.currentData.data;
        if (!data || data.length === 0) return null;
        const headers = this.getVisibleHeaders(this.currentData.headers || Object.keys(data[0]), data);
        const labelKey = headers.find(h => h === 'Category' || h === 'Branch' || h === 'Column_0') || headers[0];
        const years = headers.filter(h => h !== labelKey);
        const values = {}, cats = [];
        data.forEach(row => {
            const cat = this.normalizeCategory(row[labelKey]);
            if (!cat) return;
            if (!values[cat]) { values[cat] = {}; cats.push(cat); }
            years.forEach(y => {
                const v = Number(row[y]);
                if (row[y] !== null && row[y] !== '' && isFinite(v)) values[cat][y] = (values[cat][y] || 0) + v;
            });
        });
        const order = Object.keys(GarrisonTable.CATEGORY_INFO);
        cats.sort((a, b) => {
            const ra = order.indexOf(a), rb = order.indexOf(b);
            return (ra === -1 ? 99 : ra) - (rb === -1 ? 99 : rb);
        });
        const totals = {};
        years.forEach(y => { totals[y] = cats.reduce((n, c) => n + (values[c][y] || 0), 0); });
        let mixed = 0;
        const colors = {};
        cats.forEach(c => { colors[c] = this.categoryColor(c, GarrisonTable.CATEGORY_INFO[c] ? 0 : mixed++); });
        return { cats, years: years.filter(y => totals[y] > 0), values, totals, colors };
    }

    compositionHtml() {
        const comp = this.computeComposition();
        this.composition = comp;
        if (!comp || comp.years.length === 0) return '';
        const lang = localStorage.getItem('siteLanguage') || 'en';
        const tr = lang === 'tr';
        const yr = y => this.escapeHtml(String(y).replace(/\.0$/, ''));
        if (this.compositionYear === undefined || comp.years.indexOf(this.compositionYear) === -1 || this.compositionKey !== this.currentGarrisonKey) {
            this.compositionYear = comp.years[0];
            this.compositionKey = this.currentGarrisonKey;
        }

        let html = '<div class="composition-section">';
        html += '<h3 class="composition-title"><i class="fas fa-chart-pie"></i> ' + (tr ? 'Garnizonun bileşimi' : 'Garrison composition') + '</h3>';
        html += '<p class="composition-note">' + (tr
            ? 'Her kategorinin o yılki toplam mevcuda oranı. Kaynakta ayrılmadan verilen birleşik gruplar (ör. Piyade + Topçu) ayrı bir kategori olarak gösterilir.'
            : "Each category's share of the total strength in that year. Combined groups that the source does not split (e.g. Infantry + Gunner) are shown as a category of their own.") + '</p>';

        // Pie chart for one year
        html += '<div class="composition-pie-wrap">';
        html += '<div class="composition-pie-controls"><label for="composition-year">' + (tr ? 'Yıl' : 'Year') + '</label> <select id="composition-year">';
        comp.years.forEach(y => { html += '<option value="' + this.escapeHtml(y) + '"' + (y === this.compositionYear ? ' selected' : '') + '>' + yr(y) + '</option>'; });
        html += '</select></div>';
        html += '<div class="composition-pie" id="composition-pie">' + this.pieHtml(this.compositionYear, lang) + '</div>';
        html += '</div>';

        // Percentage table
        html += '<div class="table-wrapper"><table class="garrison-table composition-table"><thead><tr><th>' + (tr ? 'Kategori' : 'Category') + '</th>';
        comp.years.forEach(y => { html += '<th>' + yr(y) + '</th>'; });
        html += '</tr></thead><tbody>';
        comp.cats.forEach(c => {
            html += '<tr><td><span class="composition-swatch" style="background:' + comp.colors[c] + '"></span>' + this.escapeHtml(this.categoryLabel(c, lang)) + '</td>';
            comp.years.forEach(y => {
                const v = comp.values[c][y];
                html += '<td>' + (v === undefined ? '' : (100 * v / comp.totals[y]).toFixed(1) + '%') + '</td>';
            });
            html += '</tr>';
        });
        html += '<tr class="composition-total"><td>' + (tr ? 'Toplam (kişi)' : 'Total (men)') + '</td>';
        comp.years.forEach(y => { html += '<td>' + comp.totals[y] + '</td>'; });
        html += '</tr></tbody></table></div></div>';
        return html;
    }

    pieHtml(year, lang) {
        const comp = this.composition;
        const total = comp.totals[year];
        const slices = comp.cats.filter(c => (comp.values[c][year] || 0) > 0).map(c => ({ cat: c, v: comp.values[c][year] }));
        const R = 90, C = 100;
        let svg = '<svg viewBox="0 0 200 200" width="200" height="200" role="img" aria-label="' +
                  this.escapeHtml((lang === 'tr' ? 'Bileşim, ' : 'Composition, ') + String(year)) + '">';
        if (slices.length === 1) {
            svg += '<circle cx="' + C + '" cy="' + C + '" r="' + R + '" fill="' + comp.colors[slices[0].cat] + '"><title>' +
                   this.escapeHtml(this.categoryLabel(slices[0].cat, lang)) + ': 100%</title></circle>';
        } else {
            let a0 = -Math.PI / 2;
            slices.forEach(s => {
                const a1 = a0 + 2 * Math.PI * s.v / total;
                const x0 = C + R * Math.cos(a0), y0 = C + R * Math.sin(a0);
                const x1 = C + R * Math.cos(a1), y1 = C + R * Math.sin(a1);
                const large = (a1 - a0) > Math.PI ? 1 : 0;
                svg += '<path d="M' + C + ',' + C + ' L' + x0.toFixed(2) + ',' + y0.toFixed(2) + ' A' + R + ',' + R + ' 0 ' + large + ' 1 ' +
                       x1.toFixed(2) + ',' + y1.toFixed(2) + ' Z" fill="' + comp.colors[s.cat] + '" stroke="#fff" stroke-width="1.5"><title>' +
                       this.escapeHtml(this.categoryLabel(s.cat, lang)) + ': ' + (100 * s.v / total).toFixed(1) + '% (' + s.v + ')</title></path>';
                a0 = a1;
            });
        }
        svg += '</svg>';
        let legend = '<ul class="composition-legend">';
        slices.forEach(s => {
            legend += '<li><span class="composition-swatch" style="background:' + comp.colors[s.cat] + '"></span>' +
                      this.escapeHtml(this.categoryLabel(s.cat, lang)) + ' <strong>' + (100 * s.v / total).toFixed(1) + '%</strong> <span class="composition-count">(' + s.v + ')</span></li>';
        });
        legend += '<li class="composition-legend-total">' + (lang === 'tr' ? 'Toplam' : 'Total') + ': ' + total + '</li></ul>';
        return svg + legend;
    }

    bindComposition() {
        const sel = document.getElementById('composition-year');
        if (!sel) return;
        sel.addEventListener('change', () => {
            this.compositionYear = sel.value;
            const lang = localStorage.getItem('siteLanguage') || 'en';
            document.getElementById('composition-pie').innerHTML = this.pieHtml(sel.value, lang);
        });
    }

    // =========================================================================
    // Search
    // =========================================================================
    
    setupSearch() {
        if (!this.searchInput) return;
        
        let searchTimeout;
        this.searchInput.addEventListener('input', (e) => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                this.filterTable(e.target.value);
            }, 300);
        });
    }

    filterTable(searchTerm) {
        if (!this.currentData) return;

        const term = searchTerm.toLowerCase().trim();

        if (!term) {
            this.filteredData = this.currentData.data;
        } else {
            this.filteredData = this.currentData.data.filter(row => {
                return Object.values(row).some(value => {
                    if (value === null || value === undefined) return false;
                    return String(value).toLowerCase().includes(term);
                });
            });
        }

        this.renderTable();
        this.updateResultsCount();
    }

    updateSearchPlaceholder() {
        if (!this.searchInput) return;
        const lang = localStorage.getItem('siteLanguage') || 'en';
        this.searchInput.placeholder = lang === 'tr' ? 'Tabloda ara...' : 'Search in table...';
    }

    // =========================================================================
    // Excel Export
    // =========================================================================
    
    setupDownloadButton() {
        if (!this.downloadButton) return;
        this.downloadButton.addEventListener('click', () => this.downloadExcel());
    }
    
    updateDownloadButtonText() {
        if (!this.downloadButton) return;
        const lang = localStorage.getItem('siteLanguage') || 'en';
        const text = lang === 'tr' ? "Excel'e Aktar" : 'Export to Excel';
        this.downloadButton.innerHTML = '<i class="fas fa-file-excel"></i> ' + text;
    }
    
    downloadExcel() {
        if (!this.currentData || !this.filteredData || !this.currentGarrisonName) {
            alert('Please select a garrison first');
            return;
        }
        
        if (typeof XLSX === 'undefined') {
            alert('Excel export library not loaded. Please refresh the page.');
            return;
        }
        
        const headers = this.getVisibleHeaders(this.currentData.headers || Object.keys(this.filteredData[0]), this.filteredData);
        const lang = localStorage.getItem('siteLanguage') || 'en';
        
        // Header row
        const displayHeaders = headers.map(h => {
            if (h === 'Column_0' || h === 'Branch' || h === 'Category') {
                return lang === 'tr' ? 'Kategori' : 'Category';
                }
            return String(h).replace(/\.0$/, '');
        });

        const excelData = [displayHeaders];
        
        this.filteredData.forEach(row => {
            const rowData = headers.map(header => {
                    const value = row[header];
                    let displayValue = value !== null && value !== undefined ? String(value) : '';
                    displayValue = displayValue.replace(/\.0$/, '');
                return displayValue;
                });
            excelData.push(rowData);
        });
        
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(excelData);
        
        // Auto-size columns
        const colWidths = [];
        excelData.forEach(row => {
            row.forEach((cell, i) => {
                const cellLength = String(cell).length;
                if (!colWidths[i] || colWidths[i] < cellLength) {
                    colWidths[i] = cellLength;
                }
            });
        });
        ws['!cols'] = colWidths.map(w => ({ wch: Math.min(w + 2, 50) }));
        
        XLSX.utils.book_append_sheet(wb, ws, this.currentGarrisonName.substring(0, 31));
        
        const viewLabel = this.currentView === 'raw' ? 'detailed' : 'categorized';
        const filename = `${this.currentGarrisonName}_${viewLabel}_${new Date().toISOString().slice(0, 10)}.xlsx`;
        XLSX.writeFile(wb, filename);

        // Let the page know a dataset export just happened, so it can show a
        // citation reminder popup (see database.html) alongside the download.
        document.dispatchEvent(new CustomEvent('danfront:datasetDownloaded'));
    }
    
    // =========================================================================
    // Info Badge
    // =========================================================================

    updateInfoBadge() {
        if (!this.infoBadge) return;
        const meta = this.getMetadata();
        if (!meta) {
            this.infoBadge.textContent = '';
            return;
        }
        
        const lang = localStorage.getItem('siteLanguage') || 'en';
        const viewLabel = this.currentView === 'raw'
            ? (lang === 'tr' ? 'Detaylı görünüm' : 'Detailed view')
            : (lang === 'tr' ? 'Kategorize görünüm' : 'Categorized view');

        const garrisonCount = meta.total_garrisons || 0;
        const rowCount = meta.total_rows || 0;

        if (lang === 'tr') {
            this.infoBadge.textContent = `${viewLabel}: ${garrisonCount} garnizon, ${rowCount} kayıt`;
        } else {
            this.infoBadge.textContent = `${viewLabel}: ${garrisonCount} garrisons, ${rowCount} records`;
        }
    }
    
    // =========================================================================
    // URL Parameters
    // =========================================================================

    handleUrlParameters() {
        const urlParams = new URLSearchParams(window.location.search);
        const viewParam = urlParams.get('view');
        const garrisonParam = urlParams.get('garrison');

        if (viewParam === 'categorized') {
            this.switchView('categorized');
        } else if (viewParam === 'raw') {
            this.switchView('raw');
        }

        // Auto-select garrison if specified
        if (garrisonParam) {
            const decoded = decodeURIComponent(garrisonParam).trim().toLowerCase();
            // Try to find in categorized first, then raw
            this.autoSelectGarrison(decoded);
                }
            }
            
    // Normalize strings with NFC to handle composed vs decomposed Unicode
    normalizeNFC(str) {
        const s = str.toLowerCase().trim();
        return (typeof s.normalize === 'function') ? s.normalize('NFC') : s;
    }

    autoSelectGarrison(searchName) {
        // Apply NFC normalization to the search term
        const searchNFC = this.normalizeNFC(searchName);

        // Search both data stores for a matching garrison
        const catStore = (typeof GARRISON_DATA_CATEGORIZED !== 'undefined') ? GARRISON_DATA_CATEGORIZED : {};
        const rawStore = (typeof GARRISON_DATA_RAW !== 'undefined') ? GARRISON_DATA_RAW : {};

        // When view=raw is requested (e.g. from map popup), prefer Detailed (raw) view first
        const viewParam = new URLSearchParams(window.location.search).get('view');
        const stores = viewParam === 'raw'
            ? [{ store: rawStore, view: 'raw' }, { store: catStore, view: 'categorized' }]
            : [{ store: catStore, view: 'categorized' }, { store: rawStore, view: 'raw' }];

        for (const { store, view } of stores) {
            for (const [key, data] of Object.entries(store)) {
                const name = this.normalizeNFC(data.garrison_name || '');
                if (name === searchNFC || name.includes(searchNFC) || searchNFC.includes(name)) {
                    // Found a match - switch to appropriate view
                    if (this.currentView !== view) {
                        // Force view switch (bypass early-return by setting different value first)
                        this.currentView = (view === 'raw') ? 'categorized' : 'raw';
                        this.switchView(view);
        }
        
                    // Ensure eyalets are populated for current view
                    this.populateEyalets();
        
                    // Set the eyalet
                    const eyaletName = data.eyalet;
                    if (eyaletName) {
                        this.eyaletSelect.value = eyaletName;
                        this.onEyaletChange();

                        // For raw view, set sancak if available
                        if (view === 'raw' && data.sancak) {
                            // Use setTimeout to let DOM update after onEyaletChange populates sancaks
                            setTimeout(() => {
                                this.sancakSelect.value = data.sancak;
                                this.onSancakChange();

                                // Then select the garrison after sancak populates garrisons
                                setTimeout(() => {
                                    this.garrisonSelect.value = key;
                                    this.onGarrisonChange();
                                }, 50);
                            }, 50);
        } else {
                            // Categorized view or raw without sancak: garrison dropdown is already populated
                            setTimeout(() => {
                                this.garrisonSelect.value = key;
                                this.onGarrisonChange();
                            }, 50);
                        }
                    }
                    return;
                }
            }
        }
    }

    // =========================================================================
    // Utility
    // =========================================================================
    
    updateResultsCount() {
        if (!this.resultsCount) return;
        
        const total = this.currentData ? this.currentData.data.length : 0;
        const filtered = this.filteredData ? this.filteredData.length : 0;
        const lang = localStorage.getItem('siteLanguage') || 'en';
        
        if (filtered === total) {
            const rowWord = lang === 'tr' ? 'satır' : (total === 1 ? 'row' : 'rows');
            this.resultsCount.textContent = `${total} ${rowWord}`;
        } else {
            if (lang === 'tr') {
                this.resultsCount.textContent = `${total} satırdan ${filtered} tanesi gösteriliyor`;
            } else {
                this.resultsCount.textContent = `Showing ${filtered} of ${total} rows`;
        }
        }
    }
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    showLoading(show) {
        if (this.loadingIndicator) {
            this.loadingIndicator.style.display = show ? 'block' : 'none';
        }
        if (this.tableContainer && show) {
            this.tableContainer.innerHTML = '';
        }
    }
    
    showError(message) {
        if (this.errorMessage) {
            this.errorMessage.textContent = message;
            this.errorMessage.style.display = 'block';
        }
    }
    
    hideError() {
        if (this.errorMessage) {
            this.errorMessage.style.display = 'none';
        }
    }
    
    clearTable() {
        if (this.tableContainer) this.tableContainer.innerHTML = '';
        if (this.resultsCount) this.resultsCount.textContent = '';
        if (this.searchInput) {
            this.searchInput.value = '';
            this.searchInput.disabled = true;
        }
        if (this.downloadButton) this.downloadButton.disabled = true;
        this.currentData = null;
        this.filteredData = null;
        this.currentGarrisonKey = null;
        this.currentGarrisonName = null;
    }
}

// Initialize when script loads
const garrisonTable = new GarrisonTable();
