/* Copyright (c) 2026 Cappysan. All rights reserved. */

Ext.define('AS.ARC.apps.prometheus.core', {
    extend: 'Ext.util.Observable',

    apiUrl: AS.ARC.util.getUserAppsPath() + 'cappysan-prometheus/' + 'prometheus.cgi',

    constructor: function (config) {
        Ext.apply(this, config);
        this.callParent();
        this.init(config);
    },

    init: function () {
        var fn = this;

        fn.win = fn.desktop.createWindow({
            app:       fn.app,
            id:        fn.id,
            itemId:    fn.id,
            title:     '<div class="as-header" style="background-image:url(' + AS.ARC.util.fixDc('/apps/cappysan-prometheus/images/icon-app-task.png') + ');background-position:50%;background-repeat:no-repeat;"></div><div class="as-header-text">Prometheus</div>',

            width:     720,
            height:    550,
            minWidth:  720,
            minHeight: 550,
            resizable: true,
            border:    false,
            layout:    'fit',
            items:     [fn.getMainPanel()],
            listeners: {
                afterrender: function (win) {
                    win.header.items.items[1].hide();
                    // Same classes as the ADM applications with a tab panel (cf: AS.ARC._appSelectorBase.openFn)
                    win.el.dom.querySelector('.x-window-header').classList.add('as-window-header-no-tab');
                    win.el.dom.classList.add('as-fnunction-panel-has-tab');
                    // 10px divider as in RADIUS Server; the layout must be redone, otherwise the
                    // content keeps the space of the default divider and covers the rest of it
                    var main = win.down('#main');
                    main.layout.splitters.west.setWidth(10);
                    if (main.updateLayout) { main.updateLayout(); } else { main.doLayout(); }
                    fn.navGrid.getSelectionModel().select(0);
                },
                // Changes not applied: ask before closing
                beforeclose: function (win) {
                    if (fn._closeConfirmed || !fn.pageChanged()) { return true; }
                    fn.confirmLeave(function () { fn._closeConfirmed = true; win.close(); });
                    return false;
                },
                // The positions are only up to date once the window layout is done
                resize: function () {
                    Ext.defer(function () {
                        if (fn.win && !fn.win.isDestroyed) { fn.resizeTargetsGrid(); }
                    }, 50);
                },
                close: function () {
                    fn.stopStatus();
                }
            }
        });
    },

    getNavGrid: function () {
        var fn = this;

        fn.navGrid = Ext.create('Ext.grid.Panel', {
            itemId: 'navGrid',
            store: Ext.create('Ext.data.ArrayStore', {
                fields: ['title', 'tabId'],
                data: [
                    [_S('PROMETHEUS', 'TAB_SETTINGS'),  'settings'],
                    [_S('PROMETHEUS', 'TAB_EXPORTERS'), 'exporters']
                ]
            }),
            hideHeaders: true,
            height:      '100%',
            border:      false,
            columns: [{
                flex:     1,
                renderer: function (v, metadata, record) {
                    var icons = {
                        settings:  AS.ARC.util.fixDc('/apps/cappysan-prometheus/images/icon-fn-settings.png'),
                        exporters: AS.ARC.util.fixDc('/apps/cappysan-prometheus/images/icon-fn-node-exporter.png')
                    };
                    var iconUrl = icons[record.data.tabId] || icons.settings;
                    return '<div class="fn-block">' +
                           '<div class="fn-icon" style="background-image:url(' + iconUrl + ');background-repeat:no-repeat;background-position:center center;background-size:contain;"></div>' +
                           '<div class="fn-title" style="width:150px;opacity:1;">' + record.data.title + '</div>' +
                           '<div class="x-clear"></div>' +
                           '</div>';
                }
            }],
            listeners: {
                // Changes not applied: ask before changing the page
                beforeselect: function (model, record) {
                    if (fn._confirmed) { fn._confirmed = false; return true; }
                    if (!fn.pageChanged()) { return true; }
                    fn.confirmLeave(function () { fn._confirmed = true; model.select(record); });
                    return false;
                },
                selectionchange: function (model, selections) {
                    if (selections.length > 0) {
                        fn.switchTab(selections[0].get('tabId'));
                    }
                }
            }
        });

        return fn.navGrid;
    },

    switchTab: function (tabId, subTab) {
        var fn        = this,
            cardPanel = fn.win.down('#cardPanel');

        fn.stopStatus();
        fn.win.el.mask(_S('COMMON', 'LOADING'));

        // Exporters: the health of the targets is fetched at the same time as the page
        if (tabId === 'exporters') { fn.refreshHealth(); }

        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'get', tab: tabId }),
            method: 'post',
            success: function (json) {
                fn.win.el.unmask();
                cardPanel.removeAll();
                fn._json = json;
                if (tabId === 'settings')  { fn.renderSettingsTab(cardPanel, json, subTab); fn.startStatus(); }
                if (tabId === 'exporters') { fn.renderExportersTab(cardPanel, json); fn.applyHealth(); }
                if (fn._pendingTip) {
                    var tip = fn._pendingTip;
                    fn._pendingTip = null;
                    Ext.defer(function () { fn.showStatusTip(tip); }, 100);
                }
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    // The current page has changes that were not applied
    pageChanged: function () {
        var fn = this;
        if (!fn.win || fn.win.isDestroyed) { return false; }
        if (fn.win.down('#settingsTabs'))          { return fn.settingsChanged(fn.settingsTabIndex()); }
        if (fn.win.down('#exportersTargetsGrid'))  { return fn.exportersChanged(); }
        return false;
    },

    footerConfig: function (handler) {
        return {
            xtype: 'toolbar',
            dock:  'bottom',
            ui:    'footer',
            items: [
                { xtype: 'displayfield', itemId: 'statusTip', width: 350, hidden: true, value: '' },
                { xtype: 'component', flex: 1 },
                {
                    xtype:   'button',
                    text:    _S('COMMON', 'APPLY'),
                    handler: handler
                }
            ]
        };
    },

    /* ── Settings tab ───────────────────────────────────────────────────── */
    // Horizontal tabs: General, Prometheus, Web Configuration. Each tab has its
    // own Apply: General restarts Prometheus, the other tabs reload it.
    SETTINGS_TABS: [
        { keys: ['listen_address', 'storage_volume', 'cmdline_append'], act: 'restart' },
        { keys: ['scrape_interval', 'evaluation_interval', 'scrape_timeout', 'retention_time', 'retention_size'], act: 'reload' },
        { keys: ['tls', 'rl_interval', 'rl_burst'], act: 'reload' }
    ],

    renderSettingsTab: function (cardPanel, json, active) {
        var fn         = this,
            labelWidth = 160,
            defaults   = json.defaults || {},
            set        = json.set || {},
            page       = function (index, title, items) {
                return {
                    title:       title,
                    cls:         'as-page-panel app-cappysan-prometheus',
                    border:      false,
                    layout:      'anchor',
                    autoScroll:  true,
                    defaults:    { anchor: '100%' },
                    items:       items,
                    dockedItems: [fn.footerConfig(function () { fn.saveSettingsTab(index); })]
                };
            };

        var volumes = Ext.Array.map(json.volumes || [], function (v) {
            return [v, v === json.default_volume ? Ext.String.format(_S('PROMETHEUS', 'VOLUME_DEFAULT'), v) : v];
        });

        var general = page(0, _S('PROMETHEUS', 'TAB_GENERAL'), [fn.statusBoxConfig(json.uptime), {
            xtype:    'fieldset',
            title:    _S('PROMETHEUS', 'SECTION_INFORMATION'),
            defaults: { anchor: '100%' },
            items: [{
                xtype:      'displayfield',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_TSDB_SIZE')),
                labelWidth: labelWidth,
                value:      fn.formatBytes(json.tsdb_size_bytes)
            }]
        }, {
            xtype:    'fieldset',
            title:    _S('PROMETHEUS', 'SECTION_CONFIGURATION'),
            defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
            items: [{
                xtype:      'textfield',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_LISTEN_ADDRESS')),
                labelWidth: labelWidth,
                itemId:     'settingsListenAddress',
                listeners:  fn.placeholder(defaults.listen_address),
                value:      set.listen_address || ''
            }, {
                // The space used of the selected volume, to its right
                xtype:      'fieldcontainer',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_STORAGE_VOLUME')),
                labelWidth: labelWidth,
                layout:     'hbox',
                items: [{
                    xtype:      'combo',
                    width:      180,
                    itemId:     'settingsStorageVolume',
                    store:      volumes,
                    editable:   false,
                    queryMode:  'local',
                    value:      json.storage_volume || json.default_volume,
                    listeners:  {
                        change: function (combo, value) { fn.updateVolumeUsage(value); }
                    }
                }, {
                    xtype:  'displayfield',
                    itemId: 'settingsVolumeUsage',
                    margin: '0 0 0 10',
                    value:  fn.volumeUsageText(json.storage_volume || json.default_volume)
                }]
            }, {
                xtype:  'displayfield',
                cls:    'note-string',
                margin: '0 0 6 ' + (labelWidth + 5),
                value:  _S('PROMETHEUS', 'DESC_STORAGE_VOLUME')
            }, {
                xtype:      'textfield',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_CMDLINE_APPEND')),
                labelWidth: labelWidth,
                itemId:     'settingsCmdlineAppend',
                value:      set.cmdline_append || ''
            }]
        }]);

        var field = function (label, itemId, key) {
            return {
                xtype:      'textfield',
                fieldLabel: label,
                labelWidth: labelWidth,
                itemId:     itemId,
                listeners:  fn.placeholder(defaults[key]),
                value:      set[key] || ''
            };
        };

        var prometheus = page(1, _S('PROMETHEUS', 'TAB_PROMETHEUS'), [{
            xtype:    'fieldset',
            title:    _S('PROMETHEUS', 'SECTION_GLOBAL'),
            defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
            items: [
                field(AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_SCRAPE_INTERVAL')),     'prometheusScrapeInterval',     'scrape_interval'),
                field(AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_EVALUATION_INTERVAL')), 'prometheusEvaluationInterval', 'evaluation_interval'),
                field(AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_SCRAPE_TIMEOUT')),      'prometheusScrapeTimeout',      'scrape_timeout')
            ]
        }, {
            xtype:    'fieldset',
            title:    _S('PROMETHEUS', 'SECTION_STORAGE'),
            defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
            items: [
                field('retention.time', 'prometheusRetentionTime', 'retention_time'),
                field('retention.size', 'prometheusRetentionSize', 'retention_size')
            ]
        }]);

        var webLabelWidth = 200,
            unset = function (value) { return value === '' || value === undefined || value === null ? null : parseInt(value, 10); };
        var web = page(2, _S('PROMETHEUS', 'TAB_WEB_CONFIGURATION'), [{
            xtype:    'fieldset',
            title:    _S('PROMETHEUS', 'SECTION_TLS'),
            defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
            items: [{
                xtype:      'checkbox',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_ENABLE_TLS')),
                labelWidth: webLabelWidth,
                itemId:     'webTlsEnabled',
                checked:    json.tls !== 'false'
            }]
        }, {
            xtype:    'fieldset',
            title:    _S('PROMETHEUS', 'SECTION_RATE_LIMIT'),
            defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
            items: [{
                // Empty: unset
                xtype:         'numberfield',
                fieldLabel:    AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_RL_INTERVAL')),
                labelWidth:    webLabelWidth,
                itemId:        'webRlInterval',
                value:         unset(json.rl_interval),
                allowBlank:    true,
                minValue:      0,
                maxValue:      60,
                allowDecimals: false
            }, {
                xtype:  'displayfield',
                value:  _S('PROMETHEUS', 'HELP_RL_INTERVAL'),
                margin: '0 0 6 ' + (webLabelWidth + 5)
            }, {
                xtype:         'numberfield',
                fieldLabel:    AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_RL_BURST')),
                labelWidth:    webLabelWidth,
                itemId:        'webRlBurst',
                value:         unset(json.rl_burst),
                allowBlank:    true,
                minValue:      0,
                maxValue:      999,
                allowDecimals: false
            }, {
                xtype:  'displayfield',
                value:  _S('PROMETHEUS', 'HELP_RL_BURST'),
                margin: '0 0 6 ' + (webLabelWidth + 5)
            }]
        }]);

        cardPanel.add(Ext.create('Ext.panel.Panel', {
            border: false,
            layout: { type: 'vbox', align: 'stretch' },
            items: [{
                xtype:          'tabpanel',
                itemId:         'settingsTabs',
                cls:            'as-tab-panel',
                border:         false,
                flex:           1,
                minButtonWidth: 90,
                activeTab:      active || 0,
                items:          [general, prometheus, web],
                listeners: {
                    // Changes not applied: ask, then reload the settings
                    beforetabchange: function (panel, newTab) {
                        if (!fn.settingsChanged(fn.settingsTabIndex())) { return true; }
                        fn.confirmLeave(function () { fn.switchTab('settings', panel.items.indexOf(newTab)); });
                        return false;
                    }
                }
            }]
        }));
    },

    settingsTabIndex: function () {
        var tabs = this.win.down('#settingsTabs');
        return tabs ? tabs.items.indexOf(tabs.getActiveTab()) : -1;
    },

    volumeUsageText: function (volume) {
        var usage = ((this._json && this._json.volume_usage) || {})[volume];
        if (!usage) { return ''; }
        return Ext.String.format(_S('PROMETHEUS', 'VOLUME_USAGE'), this.formatBytes(usage[0]), this.formatBytes(usage[1]));
    },

    updateVolumeUsage: function (volume) {
        var field = this.win.down('#settingsVolumeUsage');
        if (field) { field.setValue(this.volumeUsageText(volume)); }
    },

    // The default value, shown in grey in an empty field. A HTML placeholder, not an
    // emptyText: a field with an emptyText loses a typed value equal to it.
    placeholder: function (value) {
        return {
            afterrender: function (c) {
                if (value && c.inputEl) { c.inputEl.dom.setAttribute('placeholder', value); }
            }
        };
    },

    // Text of a field, empty when unset
    rawValue: function (id) {
        var c = this.win.down('#' + id);
        return c ? Ext.String.trim(String(c.getValue() || '')) : '';
    },

    // Empty values are unset
    settingsValues: function () {
        var fn  = this,
            get = function (id) { var c = fn.win.down('#' + id); return c ? c.getValue() : ''; },
            num = function (id) { var v = get(id); return (v === null || v === '' || isNaN(v)) ? '' : String(parseInt(v, 10)); };
        return {
            listen_address:      fn.rawValue('settingsListenAddress'),
            storage_volume:      get('settingsStorageVolume') || '',
            cmdline_append:      fn.rawValue('settingsCmdlineAppend'),
            scrape_interval:     fn.rawValue('prometheusScrapeInterval'),
            evaluation_interval: fn.rawValue('prometheusEvaluationInterval'),
            scrape_timeout:      fn.rawValue('prometheusScrapeTimeout'),
            retention_time:      fn.rawValue('prometheusRetentionTime'),
            retention_size:      fn.rawValue('prometheusRetentionSize'),
            tls:                 get('webTlsEnabled') ? '1' : '0',
            rl_interval:         num('webRlInterval'),
            rl_burst:            num('webRlBurst')
        };
    },

    // Values of one horizontal tab
    settingsTabValues: function (index) {
        var all    = this.settingsValues(),
            values = {};
        Ext.each((this.SETTINGS_TABS[index] || { keys: [] }).keys, function (key) { values[key] = all[key]; });
        return values;
    },

    settingsChanged: function (index) {
        var json    = this._json || {},
            changed = false;
        if (index < 0) { return false; }
        Ext.Object.each(this.settingsTabValues(index), function (key, value) {
            var set = json.set || {},
                old = key === 'tls'            ? (json.tls === 'false' ? '0' : '1') :
                      key === 'storage_volume' ? json.storage_volume :
                      String(set[key] === undefined ? '' : set[key]);
            if (value !== old) { changed = true; return false; }
        });
        return changed;
    },

    // Seconds of a Prometheus duration, eg: 1m30s. null when it is not valid.
    duration: function (text) {
        var m = /^(?:(\d+)y)?(?:(\d+)w)?(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?(?:(\d+)ms)?$/.exec(text || ''),
            units = [365 * 86400, 7 * 86400, 86400, 3600, 60, 1, 0.001],
            total = 0;
        if (!text || !m) { return null; }
        for (var i = 0; i < units.length; i++) { if (m[i + 1]) { total += parseInt(m[i + 1], 10) * units[i]; } }
        return total;
    },

    // Durations, and scrape_timeout not longer than scrape_interval. An unset timeout
    // is lowered by Prometheus to the interval when needed.
    checkPrometheusTab: function () {
        var fn       = this,
            defaults = (fn._json && fn._json.defaults) || {},
            ok       = true;
        Ext.each(['prometheusScrapeInterval', 'prometheusEvaluationInterval', 'prometheusScrapeTimeout'], function (id) {
            var value = fn.rawValue(id);
            if (value && fn.duration(value) === null) {
                fn.win.down('#' + id).markInvalid(_S('PROMETHEUS', 'ERR_DURATION'));
                ok = false;
            }
        });
        if (!ok) { return false; }
        var timeout  = fn.rawValue('prometheusScrapeTimeout'),
            interval = fn.rawValue('prometheusScrapeInterval') || defaults.scrape_interval;
        if (timeout && fn.duration(timeout) > fn.duration(interval)) {
            fn.win.down('#prometheusScrapeTimeout').markInvalid(_S('PROMETHEUS', 'ERR_SCRAPE_TIMEOUT'));
            return false;
        }
        return true;
    },

    saveSettingsTab: function (index) {
        var fn = this;

        if (index === 1 && !fn.checkPrometheusTab()) { return; }

        if (!fn.settingsChanged(index)) {
            fn.showStatusTip('unchanged');
            return;
        }

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set', tab: 'settings' }),
            method: 'post',
            params: fn.settingsTabValues(index),
            success: function () {
                var act = fn.SETTINGS_TABS[index].act;
                AS.ARC.ajax({
                    url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: act }),
                    method: 'post',
                    success: function () {
                        fn.win.el.unmask();
                        fn._pendingTip = 'applied';
                        fn.switchTab('settings', index);
                        if (act === 'restart') { fn.markRestarting(); }
                    },
                    failure: function (json) {
                        fn.win.el.unmask();
                        AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
                    }
                });
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    formatBytes: function (bytes) {
        var units = ['MB', 'GB', 'TB'],
            value = (Number(bytes) || 0) / (1024 * 1024),
            i     = 0;
        while (value >= 1024 && i < units.length - 1) { value /= 1024; i++; }
        return value.toFixed(2) + ' ' + units[i];
    },

    /* ── Status tip ─────────────────────────────────────────────────────── */
    // Same field, icons, texts and animation as the ADM applications, cf: AS.ARC.statusTip
    showStatusTip: function (kind) {
        var fn    = this,
            tabs  = (fn.win && !fn.win.isDestroyed) ? fn.win.down('#settingsTabs') : null,
            page  = tabs ? tabs.getActiveTab() : fn.win,
            field = page ? page.down('#statusTip') : null,
            icon, text;

        if (!field || !field.el) { return; }
        if (kind === 'unchanged') {
            icon = '<img style="margin-right:8px;" src="resources/images/icons/' + AS.ARC.util.fixDc('alert.png') + '" alt="" >';
            text = '<span>' + _S('COMMON', 'SETTING_NO_CHANGE') + '</span>';
        } else {
            icon = '<img style="margin-right:8px;" src="resources/images/icons/common_16x16/' + AS.ARC.util.fixDc('common-icon_16X16_status_tip_ok.png') + '" alt="" >';
            text = '<span>' + _S('COMMON', 'APPLY_CHANGE') + '</span>';
        }
        if (fn._tipTimer) { clearTimeout(fn._tipTimer); }
        field.hide();
        field.setValue(icon + ' ' + text);
        field.el.fadeIn({ useDisplay: true });
        field.show();
        fn._tipTimer = setTimeout(function () {
            if (field.el && !field.isDestroyed) { field.el.fadeOut({ useDisplay: false }); }
            fn._tipTimer = null;
        }, 5000);
    },

    // Same confirmation as the ADM applications, cf: AS.ARC.fnTabPanel.onDataConfirm
    confirmLeave: function (onYes) {
        var fn = this,
            popup;

        popup = Ext.create('AS.ARC.msgWindow', {
            parentWin: fn.win,
            title:     _S('COMMON', 'CONFIRMATION'),
            width:     400,
            height:    200,
            iconType:  'question',
            asItems:   [{ xtype: 'displayfield', value: _S('COMMON', 'CONFIRM_SETTING_MODIFY') }],
            fbar: [{
                text:    _S('COMMON', 'YES'),
                handler: function () { popup.close(); onYes(); }
            }, {
                text:    _S('COMMON', 'NO'),
                handler: function () { popup.close(); }
            }]
        });
        popup.show();
    },

    /* ── Exporters tab ──────────────────────────────────────────────────── */
    renderExportersTab: function (cardPanel, json) {
        var fn = this;

        var store = Ext.create('Ext.data.Store', {
            fields:  ['job', 'target', 'scheme', 'health'],
            sorters: [{ property: 'job', direction: 'ASC' }],
            data:    Ext.Array.map(json.targets || [], function (t) { return { job: t.job, target: t.target, scheme: t.scheme, health: t.health }; })
        });

        var grid = Ext.create('Ext.grid.Panel', {
            itemId:          'exportersTargetsGrid',
            store:           store,
            border:          false,
            sortableColumns: true,
            height:          200,
            scroll:          'vertical',
            style: {
                border: '#BBB 1px solid'
            },
            columns: [{
                // Health of the target, as seen by Prometheus
                header:       '',
                dataIndex:    'health',
                menuDisabled: true,
                width:        32,
                align:        'center',
                renderer:     function (v) {
                    if (v === 'up')   { return '<span style="color:#2e7d32;font-weight:bold;" title="' + _S('PROMETHEUS', 'HEALTH_UP') + '">&#10004;</span>'; }
                    if (v === 'down') { return '<span style="color:#c62828;font-weight:bold;" title="' + _S('PROMETHEUS', 'HEALTH_DOWN') + '">&#10008;</span>'; }
                    return '<span style="color:#999;" title="' + _S('PROMETHEUS', 'HEALTH_UNKNOWN') + '">?</span>';
                }
            }, {
                header:       _S('PROMETHEUS', 'COL_JOB_NAME'),
                dataIndex:    'job',
                menuDisabled: true,
                width:        150
            }, {
                header:       _S('PROMETHEUS', 'COL_NE_TARGET'),
                dataIndex:    'target',
                menuDisabled: true,
                flex:         1
            }, {
                header:       _S('PROMETHEUS', 'COL_NE_SCHEME'),
                dataIndex:    'scheme',
                menuDisabled: true,
                width:        170,
                renderer:     function (v) { return v === 'httpx' ? _S('PROMETHEUS', 'SCHEME_HTTPS_NO_VERIFY') : v; }
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'top',
                items: [{
                    text:    _S('PROMETHEUS', 'BTN_ADD'),
                    handler: function () { fn.showExporterTargetPopup('add', null, store); }
                }, {
                    text:     _S('PROMETHEUS', 'BTN_MODIFY'),
                    itemId:   'exportersModifyBtn',
                    disabled: true,
                    handler: function () {
                        var sel = grid.getSelectionModel().getSelection();
                        if (sel.length) { fn.showExporterTargetPopup('modify', sel[0], store); }
                    }
                }, {
                    text:     _S('PROMETHEUS', 'BTN_DELETE'),
                    itemId:   'exportersDeleteBtn',
                    disabled: true,
                    handler: function () {
                        var sel = grid.getSelectionModel().getSelection();
                        if (sel.length) { store.remove(sel); }
                    }
                }]
            }],
            listeners: {
                selectionchange: function (model, sel) {
                    var has = sel.length > 0;
                    grid.down('#exportersModifyBtn').setDisabled(!has);
                    grid.down('#exportersDeleteBtn').setDisabled(!has);
                }
            }
        });

        cardPanel.add(Ext.create('Ext.panel.Panel', {
            cls:        'as-page-panel app-cappysan-prometheus',
            border:     false,
            layout:     'anchor',
            defaults:   { anchor: '100%' },
            items: [{
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_TARGETS'),
                defaults: { anchor: '100%' },
                items:    [grid]
            }],
            listeners: {
                afterlayout: function () { Ext.defer(function () { fn.resizeTargetsGrid(); }, 10); }
            },
            dockedItems: [fn.footerConfig(function () { fn.saveExportersTab(); })]
        }));
    },

    // The targets fill the page down to the Apply button, minus the fieldset padding
    resizeTargetsGrid: function () {
        var fn   = this,
            grid = (fn.win && !fn.win.isDestroyed) ? fn.win.down('#exportersTargetsGrid') : null;
        if (!grid || !grid.el) { return; }
        var fieldset = grid.up('fieldset'),
            page     = fieldset.up('panel'),
            padding  = Math.max(fieldset.el.getBottom() - grid.el.getBottom(), 0),
            h        = page.body.getBottom() - grid.el.getTop() - padding - 10;
        if (h < 120) { h = 120; }
        if (h !== grid.getHeight()) { grid.setHeight(h); }
    },

    exportersValues: function () {
        var fn      = this,
            grid    = fn.win.down('#exportersTargetsGrid'),
            targets = [];
        if (grid) {
            grid.getStore().each(function (rec) {
                var t = Ext.String.trim(rec.get('target'));
                if (!t) { return; }
                targets.push({ job: rec.get('job'), target: t, scheme: rec.get('scheme') || 'http' });
            });
        }
        return targets;
    },

    exportersChanged: function () {
        var key = function (t) { return t.job + ',' + t.target + ',' + t.scheme; },
            now = Ext.Array.map(this.exportersValues(), key).sort().join('|'),
            old = Ext.Array.map((this._json && this._json.targets) || [], key).sort().join('|');
        return now !== old;
    },

    showExporterTargetPopup: function (mode, record, store) {
        var fn       = this,
            isModify = (mode === 'modify'),
            scheme   = isModify ? (record.get('scheme') || 'http') : 'http';

        fn.exporterTargetPopup = Ext.create('AS.ARC.msgWindow', {
            parentWin: fn.win,
            title:     isModify ? _S('PROMETHEUS', 'TITLE_MODIFY_TARGET') : _S('PROMETHEUS', 'TITLE_ADD_TARGET'),
            width:     600,
            height:    320,
            iconType:  'info',
            asItems: [{
                xtype:      'textfield',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_JOB_NAME')),
                itemId:     'popupJob',
                labelWidth: 100,
                width:      400,
                emptyText:  _S('PROMETHEUS', 'HINT_JOB_NAME'),
                value:      isModify ? record.get('job') : ''
            }, {
                xtype:      'textfield',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_NE_TARGET_HOST')),
                itemId:     'popupTarget',
                labelWidth: 100,
                width:      400,
                emptyText:  _S('PROMETHEUS', 'HINT_NE_TARGET_HOST'),
                value:      isModify ? record.get('target') : ''
            }, {
                xtype:      'combo',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_NE_SCHEME')),
                itemId:     'popupScheme',
                labelWidth: 100,
                width:      400,
                store:      ['http', 'https'],
                editable:   false,
                value:      scheme === 'http' ? 'http' : 'https',
                listeners:  {
                    change: function (combo, value) { fn.exporterTargetPopup.down('#popupVerify').setVisible(value === 'https'); }
                }
            }, {
                // https without verification: httpx
                xtype:      'checkbox',
                itemId:     'popupVerify',
                boxLabel:   _S('PROMETHEUS', 'LABEL_TLS_VERIFY'),
                margin:     '0 0 0 105',
                hidden:     scheme === 'http',
                checked:    scheme !== 'httpx'
            }],
            fbar: [{
                text:    _S('COMMON', 'OK'),
                handler: function () {
                    var jobFld = fn.exporterTargetPopup.down('#popupJob');
                    var fld    = fn.exporterTargetPopup.down('#popupTarget');
                    var scheme = fn.exporterTargetPopup.down('#popupScheme').getValue();
                    if (scheme === 'https' && !fn.exporterTargetPopup.down('#popupVerify').getValue()) { scheme = 'httpx'; }
                    if (!jobFld || !fld) { return; }

                    var job = Ext.String.trim(jobFld.getValue());
                    var val = Ext.String.trim(fld.getValue());
                    var ok  = true;

                    if (!/^[a-z0-9_-]+$/.test(job)) {
                        jobFld.markInvalid(_S('PROMETHEUS', 'ERR_JOB_NAME'));
                        ok = false;
                    }
                    if (!val || /\s/.test(val) || /^https?:\/\//i.test(val)) {
                        fld.markInvalid(_S('PROMETHEUS', 'ERR_TARGET_FORMAT'));
                        ok = false;
                    }
                    if (!ok) { return; }

                    var rec = record;
                    if (isModify) {
                        record.set('job', job);
                        record.set('target', val);
                        record.set('scheme', scheme);
                        record.set('health', '');
                    } else {
                        rec = store.add({ job: job, target: val, scheme: scheme, health: '' })[0];
                    }
                    fn.checkTarget(rec);
                    fn.exporterTargetPopup.close();
                }
            }, {
                text:    _S('COMMON', 'CANCEL'),
                handler: function () { fn.exporterTargetPopup.close(); }
            }]
        });

        fn.exporterTargetPopup.show();
    },

    // Health of the applied targets, as seen by Prometheus: one request for all of them
    refreshHealth: function () {
        var fn    = this,
            token = {};
        fn._health      = null;
        fn._healthToken = token;
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'health' }),
            method: 'post',
            success: function (json) {
                if (fn._healthToken !== token) { return; }
                fn._health = {};
                Ext.each(json.targets || [], function (t) { fn._health[t.job + ',' + t.target + ',' + t.scheme] = t.health; });
                fn.applyHealth();
            },
            failure: function () {}
        });
    },

    // All the rows at once, with a single refresh of the list
    applyHealth: function () {
        var fn   = this,
            grid = (fn.win && !fn.win.isDestroyed) ? fn.win.down('#exportersTargetsGrid') : null;
        if (!grid || !fn._health) { return; }
        var store = grid.getStore();
        store.suspendEvents();
        store.each(function (rec) {
            var health = fn._health[rec.get('job') + ',' + rec.get('target') + ',' + rec.get('scheme')];
            // Rows changed since the page was shown keep their own check
            if (health && !rec.get('health')) { rec.set('health', health); rec.commit(true); }
        });
        store.resumeEvents();
        grid.getView().refresh();
    },

    // Health of a new or modified target: its metrics are fetched by the NAS
    checkTarget: function (rec) {
        var fn = this;
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'check-target' }),
            method: 'post',
            params: { target: rec.get('target'), scheme: rec.get('scheme') },
            success: function (json) {
                if (rec.store) { rec.set('health', json.health); rec.commit(); }
            },
            failure: function () {}
        });
    },

    // Apply saves the targets, then reloads Prometheus
    saveExportersTab: function () {
        var fn = this;

        if (!fn.exportersChanged()) {
            fn.showStatusTip('unchanged');
            return;
        }

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set', tab: 'exporters' }),
            method: 'post',
            params: { targets: Ext.encode(fn.exportersValues()) },
            success: function () {
                AS.ARC.ajax({
                    url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'reload' }),
                    method: 'post',
                    success: function () {
                        fn.win.el.unmask();
                        fn._pendingTip = 'applied';
                        fn.switchTab('exporters');
                    },
                    failure: function (json) {
                        fn.win.el.unmask();
                        AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
                    }
                });
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    /* ── Uptime ─────────────────────────────────────────────────────────── */
    statusBoxConfig: function (uptime) {
        return {
            xtype:  'box',
            itemId: 'statusBox',
            style:  'margin: 0 0 10px 0;',
            html:   this.statusHtml(uptime)
        };
    },

    isRestarting: function (uptime) {
        var fn  = this,
            now = Date.now();

        if (!fn._restartAt || now >= fn._restartUntil) { return false; }
        // Restart is over once the daemon runs and was started after the click
        if (typeof uptime === 'number' && uptime >= 0 && uptime * 1000 <= (now - fn._restartAt) + 2000) {
            fn._restartAt = null;
            return false;
        }
        return true;
    },

    statusHtml: function (uptime) {
        var label = AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_UPTIME')) + ' ';

        if (this.isRestarting(uptime)) {
            return label + '<span style="color:#ef6c00;font-weight:bold;">' + _S('PROMETHEUS', 'STATUS_RESTARTING') + '</span>';
        }
        if (typeof uptime === 'number' && uptime >= 0) {
            return label + '<span style="color:#2e7d32;font-weight:bold;">' + this.formatDuration(uptime) + '</span>';
        }
        return label + '<span style="color:#c62828;font-weight:bold;">' + _S('PROMETHEUS', 'STATUS_DOWN') + '</span>';
    },

    formatDuration: function (seconds) {
        var units = [['day', 86400], ['hour', 3600], ['minute', 60]],
            parts = [];

        Ext.each(units, function (u) {
            var n = Math.floor(seconds / u[1]);
            seconds -= n * u[1];
            if (n > 0) { parts.push(n + ' ' + u[0] + (n > 1 ? 's' : '')); }
        });
        if (parts.length === 0) {
            parts.push(seconds + ' second' + (seconds === 1 ? '' : 's'));
        }
        return parts.join(', ');
    },

    markRestarting: function () {
        var fn = this;
        fn._restartAt    = Date.now();
        fn._restartUntil = fn._restartAt + 30000;
        fn.updateStatus(null);
    },

    updateStatus: function (uptime) {
        var fn  = this,
            box = (fn.win && !fn.win.isDestroyed) ? fn.win.down('#statusBox') : null;
        if (box) { box.update(fn.statusHtml(uptime)); }
    },

    startStatus: function () {
        var fn = this;
        fn.stopStatus();
        fn._statusTimer = setInterval(function () { fn.pollStatus(); }, 3000);
    },

    stopStatus: function () {
        var fn = this;
        if (fn._statusTimer) {
            clearInterval(fn._statusTimer);
            fn._statusTimer = null;
        }
    },

    pollStatus: function () {
        var fn = this;

        // Tab changed or window closed
        if (!fn.win || fn.win.isDestroyed || !fn.win.down('#statusBox')) { fn.stopStatus(); return; }

        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'status' }),
            method: 'post',
            success: function (json) { fn.updateStatus(json.uptime); },
            failure: function () {}
        });
    },

    /* ── Layout ─────────────────────────────────────────────────────────── */
    getMainPanel: function () {
        var fn = this;

        return Ext.create('Ext.panel.Panel', {
            itemId: 'main',
            border: false,
            layout: 'border',
            items: [{
                region:   'west',
                itemId:   'westPanel',
                cls:      'as-selector-panel',
                border:   false,
                split:    true,
                width:    190,
                maxWidth: 350,
                minWidth: 64,
                layout:   'fit',
                items:    [fn.getNavGrid()]
            }, {
                region: 'center',
                xtype:  'panel',
                itemId: 'cardPanel',
                cls:    'as-function-panel',
                border: false,
                layout: 'fit'
            }]
        });
    }
});

Ext.define('AS.ARC.apps.prometheus.main', {
    extend:     'AS.ARC._appBase',
    appTag:     'cappysan-prometheus',
    title:      'Prometheus',
    appMaxNum:  1,
    appOpenNum: 0,
    appIsReady: true,
    appWins:    [],

    createWindow: function () {
        var desktop = this.core.getDesktop(),
            app     = this;

        if ((this.appOpenNum === this.appMaxNum) || !this.appIsReady) {
            this.appWins[0].show();
            return;
        }

        this.appIsReady = false;

        var prometheus = Ext.create('AS.ARC.apps.prometheus.core', {
            app:     this,
            desktop: desktop,
            id:      this.id + '-' + Ext.id()
        });

        prometheus.win.on('render', function () {
            app.appOpenNum++;
            app.appIsReady = true;
        });

        prometheus.win.on('beforeclose', function () {
            app.appOpenNum--;
            app.appIsReady = true;
            app.appWins.pop();
        });

        prometheus.win.show();
        this.appWins.push(prometheus.win);
        return prometheus.win;
    }
});
