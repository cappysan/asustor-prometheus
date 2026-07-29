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
                    fn.navGrid.getSelectionModel().select(0);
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
                    [_S('PROMETHEUS', 'TAB_SETTINGS'),           'settings'],
                    [_S('PROMETHEUS', 'TAB_PROMETHEUS'),         'prometheus'],
                    [_S('PROMETHEUS', 'TAB_WEB_CONFIGURATION'),  'web-configuration'],
                    [_S('PROMETHEUS', 'TAB_APACHE'),             'apache'],
                    [_S('PROMETHEUS', 'TAB_GRAFANA_JOB'), 'grafana-job'],
                    [_S('PROMETHEUS', 'TAB_NODE_EXPORTER'), 'node-exporter'],
                    [_S('PROMETHEUS', 'TAB_PROMETHEUS_JOB'), 'prometheus-job']
                ]
            }),
            hideHeaders: true,
            height:      '100%',
            border:      false,
            columns: [{
                flex:     1,
                renderer: function (v, metadata, record) {
                    var icons = {
                        settings:        AS.ARC.util.fixDc('/apps/cappysan-prometheus/images/icon-fn-settings.png'),
                        prometheus:           AS.ARC.util.fixDc('/apps/cappysan-prometheus/images/icon-fn-prometheus.png'),
                        'web-configuration':  AS.ARC.util.fixDc('/apps/cappysan-prometheus/images/icon-fn-configuration.png'),
                        apache:               AS.ARC.util.fixDc('/apps/cappysan-prometheus/images/icon-fn-apache.png'),
                        'node-exporter': AS.ARC.util.fixDc('/apps/cappysan-prometheus/images/icon-fn-node-exporter.png'),
                        'prometheus-job': AS.ARC.util.fixDc('/apps/cappysan-prometheus/images/icon-fn-node-exporter.png'),
                        'grafana-job':    AS.ARC.util.fixDc('/apps/cappysan-prometheus/images/icon-fn-node-exporter.png')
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
                selectionchange: function (model, selections) {
                    if (selections.length > 0) {
                        fn.switchTab(selections[0].get('tabId'));
                    }
                }
            }
        });

        return fn.navGrid;
    },

    switchTab: function (tabId) {
        var fn        = this,
            cardPanel = fn.win.down('#cardPanel');

        fn.win.el.mask(_S('COMMON', 'LOADING'));

        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'get', tab: tabId }),
            method: 'post',
            success: function (json) {
                fn.win.el.unmask();
                cardPanel.removeAll();
                if (tabId === 'settings')           { fn.renderSettingsTab(cardPanel, json); }
                if (tabId === 'prometheus')         { fn.renderPrometheusTab(cardPanel, json); }
                if (tabId === 'web-configuration')  { fn.renderWebConfigurationTab(cardPanel, json); }
                if (tabId === 'apache')             { fn.renderApacheTab(cardPanel, json); }
                if (tabId === 'node-exporter') { fn.renderNodeExporterTab(cardPanel, json); }
                if (tabId === 'prometheus-job') { fn.renderPrometheusJobTab(cardPanel, json); }
                if (tabId === 'grafana-job')   { fn.renderGrafanaJobTab(cardPanel, json); }
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    /* ── Settings tab ───────────────────────────────────────────────────── */
    renderSettingsTab: function (cardPanel, json) {
        var fn         = this,
            labelWidth = 160;

        var fallbackUrl = (function () {
            var apacheEnabled = json.apache_proxy_enabled === true || json.apache_proxy_enabled === 'true';

            if (apacheEnabled) {
                var fqdn = json.apache_fqdn || json.fqdn || json.hostname || 'localhost';
                return 'https://' + fqdn + '/';
            }

            var port = '9090';
            var host = json.gateway_ip || json.hostname || 'localhost';

            if (json.listen_address) {
                var parts = json.listen_address.match(/^(.+):(\d+)$/);
                if (parts) {
                    if (parts[1] !== '0.0.0.0') { host = parts[1]; }
                    port = parts[2];
                }
            }

            return 'http://' + host + ':' + port + '/';
        })();

        fn.prometheusFallbackUrl = fallbackUrl;

        cardPanel.add(Ext.create('Ext.panel.Panel', {
            cls:        'as-page-panel app-cappysan-prometheus',
            border:     false,
            layout:     'anchor',
            autoScroll: true,
            defaults:   { anchor: '100%' },
            items: [{
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_LINK'),
                defaults: { anchor: '100%' },
                items: [{
                    xtype:      'textfield',
                    itemId:     'prometheusLinkOverride',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LINK_OVERRIDE_LABEL')),
                    labelWidth: labelWidth,
                    value:      json.web_url_override || '',
                    listeners: {
                        change: function () { fn.updatePrometheusLink(); }
                    }
                }, {
                    xtype:  'displayfield',
                    itemId: 'prometheusLink',
                    value:  '<a href="' + (json.web_url_override || fallbackUrl) + '" target="_blank">' + _S('PROMETHEUS', 'LINK_OPEN') + '</a>'
                }, {
                    xtype: 'displayfield',
                    value: _S('PROMETHEUS', 'LINK_OVERRIDE_DESC')
                }]
            }, {
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_INFORMATION'),
                defaults: { anchor: '100%' },
                items: [{
                    xtype:      'displayfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_TSDB_SIZE')),
                    labelWidth: labelWidth,
                    itemId:     'settingsTsdbSize',
                    anchor:     '100%',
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
                    anchor:     '100%',
                    emptyText:  '0.0.0.0:9090',
                    value:      json.listen_address || ''
                }, {
                    xtype:      'textfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_TSDB_PATH')),
                    labelWidth: labelWidth,
                    itemId:     'settingsTsdbPath',
                    anchor:     '100%',
                    emptyText:  '/share/Configuration/prometheus/data',
                    value:      json.storage_tsdb_path || ''
                }, {
                    xtype:      'textfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_CMDLINE_APPEND')),
                    labelWidth: labelWidth,
                    itemId:     'settingsCmdlineAppend',
                    anchor:     '100%',
                    emptyText:  '--log.level=warn',
                    value:      json.cmdline_append || ''
                }]
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'bottom',
                ui:    'footer',
                items: [
                    { xtype: 'component', flex: 1 },
                    {
                        xtype:   'button',
                        text:    _S('PROMETHEUS', 'BTN_RESTART'),
                        cls:     'prometheus-btn-white',
                        handler: function () { fn.restartDaemon(); }
                    },
                    {
                        xtype:   'button',
                        text:    _S('PROMETHEUS', 'BTN_RELOAD'),
                        cls:     'prometheus-btn-white',
                        handler: function () { fn.reloadDaemon(); }
                    },
                    {
                        xtype:   'button',
                        text:    _S('COMMON', 'APPLY'),
                        handler: function () { fn.saveSettingsTab(); }
                    }
                ]
            }]
        }));
    },

    updatePrometheusLink: function () {
        var fn          = this,
            linkField   = fn.win.down('#prometheusLink'),
            urlOverride = fn.win.down('#prometheusLinkOverride');

        if (!linkField) { return; }

        var override = urlOverride ? urlOverride.getValue() : '',
            url       = override || fn.prometheusFallbackUrl || 'http://localhost:9090/';

        linkField.setValue('<a href="' + url + '" target="_blank">' + _S('PROMETHEUS', 'LINK_OPEN') + '</a>');
    },

    formatBytes: function (bytes) {
        bytes = Number(bytes) || 0;
        var mb = bytes / (1024 * 1024);
        if (mb >= 1024) {
            return (mb / 1024).toFixed(2) + ' GB';
        }
        return mb.toFixed(2) + ' MB';
    },

    saveSettingsTab: function () {
        var fn          = this,
            listenAddr  = fn.win.down('#settingsListenAddress'),
            tsdbPath    = fn.win.down('#settingsTsdbPath'),
            cmdline     = fn.win.down('#settingsCmdlineAppend'),
            urlOverride = fn.win.down('#prometheusLinkOverride');

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set', tab: 'settings' }),
            method: 'post',
            params: {
                listen_address:    listenAddr  ? (listenAddr.getValue() || '0.0.0.0:9090') : '0.0.0.0:9090',
                storage_tsdb_path: tsdbPath    ? (tsdbPath.getValue() || '/share/Configuration/prometheus/data') : '/share/Configuration/prometheus/data',
                cmdline_append:    cmdline     ? cmdline.getValue()     : '',
                web_url_override:  urlOverride ? urlOverride.getValue() : ''
            },
            success: function () {
                fn.win.el.unmask();
                fn.switchTab('settings');
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    restartDaemon: function () {
        var fn = this;

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'restart' }),
            method: 'post',
            success: function () { fn.win.el.unmask(); },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    reloadDaemon: function () {
        var fn = this;

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'reload' }),
            method: 'post',
            success: function () { fn.win.el.unmask(); },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    /* ── Prometheus tab ─────────────────────────────────────────────────── */
    renderPrometheusTab: function (cardPanel, json) {
        var fn         = this,
            labelWidth = 160;

        cardPanel.add(Ext.create('Ext.panel.Panel', {
            cls:        'as-page-panel app-cappysan-prometheus',
            border:     false,
            layout:     'anchor',
            autoScroll: true,
            defaults:   { anchor: '100%' },
            items: [{
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_GLOBAL'),
                defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
                items: [{
                    xtype:      'textfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_SCRAPE_INTERVAL')),
                    labelWidth: labelWidth,
                    itemId:     'prometheusScrapeInterval',
                    anchor:     '100%',
                    emptyText:  '15s',
                    value:      json.scrape_interval || ''
                }, {
                    xtype:      'textfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_EVALUATION_INTERVAL')),
                    labelWidth: labelWidth,
                    itemId:     'prometheusEvaluationInterval',
                    anchor:     '100%',
                    emptyText:  '15s',
                    value:      json.evaluation_interval || ''
                }, {
                    xtype:      'textfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_SCRAPE_TIMEOUT')),
                    labelWidth: labelWidth,
                    itemId:     'prometheusScrapeTimeout',
                    anchor:     '100%',
                    emptyText:  '10s',
                    value:      json.scrape_timeout || ''
                }]
            }, {
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_STORAGE'),
                defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
                items: [{
                    xtype:      'textfield',
                    fieldLabel: 'retention.time',
                    labelWidth: labelWidth,
                    itemId:     'prometheusRetentionTime',
                    anchor:     '100%',
                    emptyText:  '15d',
                    value:      json.retention_time || ''
                }, {
                    xtype:      'textfield',
                    fieldLabel: 'retention.size',
                    labelWidth: labelWidth,
                    itemId:     'prometheusRetentionSize',
                    anchor:     '100%',
                    emptyText:  '100GB',
                    value:      json.retention_size || ''
                }]
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'bottom',
                ui:    'footer',
                items: [
                    { xtype: 'component', flex: 1 },
                    {
                        xtype:   'button',
                        text:    _S('PROMETHEUS', 'BTN_RESTART'),
                        cls:     'prometheus-btn-white',
                        handler: function () { fn.restartDaemon(); }
                    },
                    {
                        xtype:   'button',
                        text:    _S('PROMETHEUS', 'BTN_RELOAD'),
                        cls:     'prometheus-btn-white',
                        handler: function () { fn.reloadDaemon(); }
                    },
                    {
                        xtype:   'button',
                        text:    _S('COMMON', 'APPLY'),
                        handler: function () { fn.savePrometheusTab(); }
                    }
                ]
            }]
        }));
    },

    savePrometheusTab: function () {
        var fn              = this,
            scrapeInterval   = fn.win.down('#prometheusScrapeInterval'),
            evalInterval     = fn.win.down('#prometheusEvaluationInterval'),
            scrapeTimeout    = fn.win.down('#prometheusScrapeTimeout'),
            retentionTime    = fn.win.down('#prometheusRetentionTime'),
            retentionSize    = fn.win.down('#prometheusRetentionSize');

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set', tab: 'prometheus' }),
            method: 'post',
            params: {
                scrape_interval:     scrapeInterval ? (scrapeInterval.getValue() || '15s') : '15s',
                evaluation_interval: evalInterval   ? (evalInterval.getValue()   || '15s') : '15s',
                scrape_timeout:      scrapeTimeout  ? (scrapeTimeout.getValue()  || '10s') : '10s',
                retention_time:      retentionTime  ? (retentionTime.getValue()  || '15d') : '15d',
                retention_size:      retentionSize  ? (retentionSize.getValue()  || '100GB') : '100GB'
            },
            success: function () {
                fn.win.el.unmask();
                fn.switchTab('prometheus');
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    /* ── Web Configuration tab ───────────────────────────────────────────── */
    renderWebConfigurationTab: function (cardPanel, json) {
        var fn         = this,
            labelWidth = 200;

        cardPanel.add(Ext.create('Ext.panel.Panel', {
            cls:        'as-page-panel app-cappysan-prometheus',
            border:     false,
            layout:     'anchor',
            autoScroll: true,
            defaults:   { anchor: '100%' },
            items: [{
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_TLS'),
                defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
                items: [{
                    xtype:      'checkbox',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_ENABLE_TLS')),
                    labelWidth: labelWidth,
                    itemId:     'webTlsEnabled',
                    checked:    (json.tls_enabled !== false && json.tls_enabled !== 'false')
                }]
            }, {
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_RATE_LIMIT'),
                defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
                items: [{
                    xtype:      'numberfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_RL_INTERVAL')),
                    labelWidth: labelWidth,
                    itemId:     'webRlInterval',
                    value:      (json.rl_interval !== undefined && json.rl_interval !== null) ? json.rl_interval : 1,
                    minValue:   0,
                    maxValue:   60,
                    allowDecimals: false
                }, {
                    xtype:  'displayfield',
                    value:  _S('PROMETHEUS', 'HELP_RL_INTERVAL'),
                    margin: '0 0 6 ' + (labelWidth + 5)
                }, {
                    xtype:      'numberfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_RL_BURST')),
                    labelWidth: labelWidth,
                    itemId:     'webRlBurst',
                    value:      (json.rl_burst !== undefined && json.rl_burst !== null) ? json.rl_burst : 20,
                    minValue:   0,
                    maxValue:   999,
                    allowDecimals: false
                }, {
                    xtype:  'displayfield',
                    value:  _S('PROMETHEUS', 'HELP_RL_BURST'),
                    margin: '0 0 6 ' + (labelWidth + 5)
                }]
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'bottom',
                ui:    'footer',
                items: [
                    { xtype: 'component', flex: 1 },
                    {
                        xtype:   'button',
                        text:    _S('PROMETHEUS', 'BTN_RESTART'),
                        cls:     'prometheus-btn-white',
                        handler: function () { fn.restartDaemon(); }
                    },
                    {
                        xtype:   'button',
                        text:    _S('COMMON', 'APPLY'),
                        handler: function () { fn.saveWebConfigurationTab(); }
                    }
                ]
            }]
        }));
    },

    saveWebConfigurationTab: function () {
        var fn       = this,
            tlsChk   = fn.win.down('#webTlsEnabled'),
            interval = fn.win.down('#webRlInterval'),
            burst    = fn.win.down('#webRlBurst');

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set', tab: 'web-configuration' }),
            method: 'post',
            params: {
                tls_enabled: tlsChk   ? (tlsChk.getValue() ? '1' : '0') : '1',
                rl_interval: interval ? String(interval.getValue())      : '1',
                rl_burst:    burst    ? String(burst.getValue())         : '20'
            },
            success: function () {
                fn.win.el.unmask();
                fn.switchTab('web-configuration');
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    /* ── Apache tab ──────────────────────────────────────────────────────── */
    renderApacheTab: function (cardPanel, json) {
        var fn = this;

        cardPanel.add(Ext.create('Ext.panel.Panel', {
            cls:        'as-page-panel app-cappysan-prometheus',
            border:     false,
            layout:     'anchor',
            autoScroll: true,
            defaults:   { anchor: '100%' },
            items: [{
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_APACHE_SETTINGS'),
                defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
                items: [{
                    xtype: 'displayfield',
                    value: _S('PROMETHEUS', 'NOTICE_HOSTS_PERSISTENCE')
                }, {
                    xtype: 'displayfield',
                    value: _S('PROMETHEUS', 'NOTICE_APACHE_SITES')
                }, {
                    xtype:      'textfield',
                    fieldLabel: _S('PROMETHEUS', 'LABEL_APACHE_HOSTNAME'),
                    itemId:     'apacheHostname',
                    emptyText:  'prometheus',
                    value:      json.apache_hostname || ''
                }, {
                    xtype:      'textfield',
                    fieldLabel: _S('PROMETHEUS', 'LABEL_APACHE_FQDN'),
                    itemId:     'apacheFqdn',
                    emptyText:  '${hostname}.${domain}',
                    value:      json.apache_fqdn || ''
                }, {
                    xtype: 'displayfield',
                    value: _S('PROMETHEUS', 'LABEL_APACHE_PLACEHOLDERS')
                }, {
                    xtype:      'textfield',
                    fieldLabel: _S('PROMETHEUS', 'LABEL_APACHE_REDIRECT'),
                    itemId:     'apacheRedirect',
                    emptyText:  'https://${server_fqdn}/',
                    value:      json.apache_redirect_to || ''
                }, {
                    xtype:      'textfield',
                    fieldLabel: _S('PROMETHEUS', 'LABEL_APACHE_PROXY_TO'),
                    itemId:     'apacheProxyTo',
                    emptyText:  'https://127.0.0.1:9090/',
                    value:      json.apache_proxy_to || ''
                }]
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'bottom',
                ui:    'footer',
                items: [
                    { xtype: 'component', flex: 1 },
                    {
                        xtype:   'button',
                        text:    _S('COMMON', 'APPLY'),
                        handler: function () { fn.saveApacheTab(); }
                    }
                ]
            }]
        }));
    },

    saveApacheTab: function () {
        var fn       = this,
            hostname = fn.win.down('#apacheHostname'),
            fqdn     = fn.win.down('#apacheFqdn'),
            redirect = fn.win.down('#apacheRedirect'),
            proxyTo  = fn.win.down('#apacheProxyTo');

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set', tab: 'apache' }),
            method: 'post',
            params: {
                apache_hostname:      hostname ? hostname.getValue() : 'prometheus',
                apache_fqdn:          fqdn     ? fqdn.getValue()     : '${hostname}.${domain}',
                apache_redirect_to:   redirect ? redirect.getValue() : 'https://${server_fqdn}/',
                apache_proxy_to:      proxyTo  ? proxyTo.getValue()  : 'https://127.0.0.1:9090/'
            },
            success: function (json) {
                fn.win.el.unmask();
                if (json && json.warning) {
                    AS.ARC.msgWindow.show({ parentWin: fn.win, title: _S('COMMON', 'WARNING'), width: 400, height: 160, iconType: 'warn', asItems: [{ xtype: 'displayfield', value: json.warning }], fbar: [{ text: _S('COMMON', 'OK'), handler: function () { this.up('window').close(); } }] });
                }
                fn.switchTab('apache');
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    /* ── Node Exporter tab ──────────────────────────────────────────────── */
    renderNodeExporterTab: function (cardPanel, json) {
        var fn         = this,
            labelWidth = 200;

        var store = Ext.create('Ext.data.Store', {
            fields:   ['target', 'scheme'],
            data:     Ext.Array.map(json.targets || [], function (t) { return { target: t.target, scheme: t.scheme }; })
        });

        var grid = Ext.create('Ext.grid.Panel', {
            itemId:          'neTargetsGrid',
            store:           store,
            border:          false,
            sortableColumns: false,
            height:          270,
            scroll:          'vertical',
            style: {
                border: '#BBB 1px solid'
            },
            columns: [{
                header:       _S('PROMETHEUS', 'COL_NE_TARGET'),
                dataIndex:    'target',
                menuDisabled: true,
                flex:         1
            }, {
                header:       _S('PROMETHEUS', 'COL_NE_SCHEME'),
                dataIndex:    'scheme',
                menuDisabled: true,
                width:        80
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'top',
                items: [{
                    text:    _S('PROMETHEUS', 'BTN_ADD'),
                    handler: function () { fn.showTargetPopup('add', null, store); }
                }, {
                    text:     _S('PROMETHEUS', 'BTN_MODIFY'),
                    itemId:   'neModifyBtn',
                    disabled: true,
                    handler: function () {
                        var sel = grid.getSelectionModel().getSelection();
                        if (sel.length) { fn.showTargetPopup('modify', sel[0], store); }
                    }
                }, {
                    text:     _S('PROMETHEUS', 'BTN_DELETE'),
                    itemId:   'neDeleteBtn',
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
                    grid.down('#neModifyBtn').setDisabled(!has);
                    grid.down('#neDeleteBtn').setDisabled(!has);
                }
            }
        });

        cardPanel.add(Ext.create('Ext.panel.Panel', {
            cls:        'as-page-panel app-cappysan-prometheus',
            border:     false,
            layout:     'anchor',
            autoScroll: true,
            defaults:   { anchor: '100%' },
            items: [{
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_NODE_EXPORTER_SETTINGS'),
                defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
                items: [{
                    xtype: 'displayfield',
                    value: _S('PROMETHEUS', 'NOTICE_NODE_EXPORTER_JOB')
                }, {
                    xtype:      'displayfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_NE_JOB_NAME')),
                    labelWidth: labelWidth,
                    value:      'node-exporter'
                }]
            }, {
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_NODE_EXPORTER_TARGETS'),
                defaults: { anchor: '100%' },
                items:    [grid]
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'bottom',
                ui:    'footer',
                items: [
                    { xtype: 'component', flex: 1 },
                    {
                        xtype:   'button',
                        text:    _S('PROMETHEUS', 'BTN_RELOAD'),
                        cls:     'prometheus-btn-white',
                        handler: function () { fn.reloadDaemon(); }
                    },
                    {
                        xtype:   'button',
                        text:    _S('COMMON', 'APPLY'),
                        handler: function () { fn.saveNodeExporterTab(); }
                    }
                ]
            }]
        }));
    },

    showTargetPopup: function (mode, record, store) {
        var fn       = this,
            isModify = (mode === 'modify');

        fn.targetPopup = Ext.create('AS.ARC.msgWindow', {
            parentWin: fn.win,
            title:     isModify ? _S('PROMETHEUS', 'TITLE_MODIFY_TARGET') : _S('PROMETHEUS', 'TITLE_ADD_TARGET'),
            width:     600,
            height:    300,
            iconType:  'info',
            asItems: [{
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
                store:      ['http', 'https', 'httpx'],
                editable:   false,
                value:      isModify ? (record.get('scheme') || 'http') : 'http'
            }, {
                xtype:      'displayfield',
                labelWidth: 100,
                hideLabel:  true,
                value:      _S('PROMETHEUS', 'DESC_NE_SCHEME_HTTPX')
            }, {
                xtype:      'displayfield',
                labelWidth: 100,
                hideLabel:  true,
                value:      _S('PROMETHEUS', 'DESC_NE_PORT')
            }],
            fbar: [{
                text:    _S('COMMON', 'OK'),
                handler: function () {
                    var fld    = fn.targetPopup.down('#popupTarget');
                    var scheme = fn.targetPopup.down('#popupScheme');
                    if (!fld) { return; }

                    var val = Ext.String.trim(fld.getValue());

                    if (!val || /^https?:\/\//i.test(val)) {
                        fld.markInvalid(_S('PROMETHEUS', 'ERR_TARGET_FORMAT'));
                        return;
                    }

                    if (isModify) {
                        record.set('target', val);
                        record.set('scheme', scheme.getValue());
                    } else {
                        store.add({ target: val, scheme: scheme.getValue() });
                    }
                    fn.targetPopup.close();
                }
            }, {
                text:    _S('COMMON', 'CANCEL'),
                handler: function () { fn.targetPopup.close(); }
            }]
        });

        fn.targetPopup.show();
    },

    saveNodeExporterTab: function () {
        var fn   = this,
            grid = fn.win.down('#neTargetsGrid');

        var httpTargets = [], httpsTargets = [], httpxTargets = [];
        if (grid) {
            grid.getStore().each(function (rec) {
                var t = Ext.String.trim(rec.get('target'));
                if (!t) { return; }
                if (rec.get('scheme') === 'httpx') {
                    httpxTargets.push(t);
                } else if (rec.get('scheme') === 'https') {
                    httpsTargets.push(t);
                } else {
                    httpTargets.push(t);
                }
            });
        }

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set', tab: 'node-exporter' }),
            method: 'post',
            params: {
                http_targets:  httpTargets.join(','),
                https_targets: httpsTargets.join(','),
                httpx_targets: httpxTargets.join(',')
            },
            success: function () {
                fn.win.el.unmask();
                fn.switchTab('node-exporter');
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    /* ── Prometheus job tab ──────────────────────────────────────────────── */
    renderPrometheusJobTab: function (cardPanel, json) {
        var fn         = this,
            labelWidth = 200;

        var store = Ext.create('Ext.data.Store', {
            fields:   ['target', 'scheme'],
            data:     Ext.Array.map(json.targets || [], function (t) { return { target: t.target, scheme: t.scheme }; })
        });

        var grid = Ext.create('Ext.grid.Panel', {
            itemId:          'promJobTargetsGrid',
            store:           store,
            border:          false,
            sortableColumns: false,
            height:          270,
            scroll:          'vertical',
            style: { border: '#BBB 1px solid' },
            columns: [{
                header:       _S('PROMETHEUS', 'COL_NE_TARGET'),
                dataIndex:    'target',
                menuDisabled: true,
                flex:         1
            }, {
                header:       _S('PROMETHEUS', 'COL_NE_SCHEME'),
                dataIndex:    'scheme',
                menuDisabled: true,
                width:        80
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'top',
                items: [{
                    text:    _S('PROMETHEUS', 'BTN_ADD'),
                    handler: function () { fn.showPrometheusJobTargetPopup('add', null, store); }
                }, {
                    text:     _S('PROMETHEUS', 'BTN_MODIFY'),
                    itemId:   'promJobModifyBtn',
                    disabled: true,
                    handler: function () {
                        var sel = grid.getSelectionModel().getSelection();
                        if (sel.length) { fn.showPrometheusJobTargetPopup('modify', sel[0], store); }
                    }
                }, {
                    text:     _S('PROMETHEUS', 'BTN_DELETE'),
                    itemId:   'promJobDeleteBtn',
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
                    grid.down('#promJobModifyBtn').setDisabled(!has);
                    grid.down('#promJobDeleteBtn').setDisabled(!has);
                }
            }
        });

        cardPanel.add(Ext.create('Ext.panel.Panel', {
            cls:        'as-page-panel app-cappysan-prometheus',
            border:     false,
            layout:     'anchor',
            autoScroll: true,
            defaults:   { anchor: '100%' },
            items: [{
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_NODE_EXPORTER_SETTINGS'),
                defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
                items: [{
                    xtype: 'displayfield',
                    value: _S('PROMETHEUS', 'NOTICE_PROMETHEUS_JOB')
                }, {
                    xtype:      'displayfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_NE_JOB_NAME')),
                    labelWidth: labelWidth,
                    value:      'prometheus'
                }]
            }, {
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_NODE_EXPORTER_TARGETS'),
                defaults: { anchor: '100%' },
                items:    [grid]
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'bottom',
                ui:    'footer',
                items: [
                    { xtype: 'component', flex: 1 },
                    {
                        xtype:   'button',
                        text:    _S('PROMETHEUS', 'BTN_RELOAD'),
                        cls:     'prometheus-btn-white',
                        handler: function () { fn.reloadDaemon(); }
                    },
                    {
                        xtype:   'button',
                        text:    _S('COMMON', 'APPLY'),
                        handler: function () { fn.savePrometheusJobTab(); }
                    }
                ]
            }]
        }));
    },

    showPrometheusJobTargetPopup: function (mode, record, store) {
        var fn       = this,
            isModify = (mode === 'modify');

        fn.promJobTargetPopup = Ext.create('AS.ARC.msgWindow', {
            parentWin: fn.win,
            title:     isModify ? _S('PROMETHEUS', 'TITLE_MODIFY_TARGET') : _S('PROMETHEUS', 'TITLE_ADD_TARGET'),
            width:     600,
            height:    300,
            iconType:  'info',
            asItems: [{
                xtype:      'textfield',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_NE_TARGET_HOST')),
                itemId:     'promJobPopupTarget',
                labelWidth: 100,
                width:      400,
                emptyText:  _S('PROMETHEUS', 'HINT_NE_TARGET_HOST'),
                value:      isModify ? record.get('target') : ''
            }, {
                xtype:      'combo',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_NE_SCHEME')),
                itemId:     'promJobPopupScheme',
                labelWidth: 100,
                width:      400,
                store:      ['http', 'https', 'httpx'],
                editable:   false,
                value:      isModify ? (record.get('scheme') || 'http') : 'http'
            }, {
                xtype:      'displayfield',
                labelWidth: 100,
                hideLabel:  true,
                value:      _S('PROMETHEUS', 'DESC_NE_SCHEME_HTTPX')
            }, {
                xtype:      'displayfield',
                labelWidth: 100,
                hideLabel:  true,
                value:      _S('PROMETHEUS', 'DESC_PROM_PORT')
            }],
            fbar: [{
                text:    _S('COMMON', 'OK'),
                handler: function () {
                    var fld    = fn.promJobTargetPopup.down('#promJobPopupTarget');
                    var scheme = fn.promJobTargetPopup.down('#promJobPopupScheme');
                    if (!fld) { return; }

                    var val = Ext.String.trim(fld.getValue());

                    if (!val || /^https?:\/\//i.test(val)) {
                        fld.markInvalid(_S('PROMETHEUS', 'ERR_TARGET_FORMAT'));
                        return;
                    }

                    if (isModify) {
                        record.set('target', val);
                        record.set('scheme', scheme.getValue());
                    } else {
                        store.add({ target: val, scheme: scheme.getValue() });
                    }
                    fn.promJobTargetPopup.close();
                }
            }, {
                text:    _S('COMMON', 'CANCEL'),
                handler: function () { fn.promJobTargetPopup.close(); }
            }]
        });

        fn.promJobTargetPopup.show();
    },

    savePrometheusJobTab: function () {
        var fn   = this,
            grid = fn.win.down('#promJobTargetsGrid');

        var httpTargets = [], httpsTargets = [], httpxTargets = [];
        if (grid) {
            grid.getStore().each(function (rec) {
                var t = Ext.String.trim(rec.get('target'));
                if (!t) { return; }
                if (rec.get('scheme') === 'httpx') {
                    httpxTargets.push(t);
                } else if (rec.get('scheme') === 'https') {
                    httpsTargets.push(t);
                } else {
                    httpTargets.push(t);
                }
            });
        }

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set', tab: 'prometheus-job' }),
            method: 'post',
            params: {
                http_targets:  httpTargets.join(','),
                https_targets: httpsTargets.join(','),
                httpx_targets: httpxTargets.join(',')
            },
            success: function () {
                fn.win.el.unmask();
                fn.switchTab('prometheus-job');
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    /* ── Grafana job tab ─────────────────────────────────────────────────── */
    renderGrafanaJobTab: function (cardPanel, json) {
        var fn         = this,
            labelWidth = 200;

        var store = Ext.create('Ext.data.Store', {
            fields:   ['target', 'scheme'],
            data:     Ext.Array.map(json.targets || [], function (t) { return { target: t.target, scheme: t.scheme }; })
        });

        var grid = Ext.create('Ext.grid.Panel', {
            itemId:          'grafanaJobTargetsGrid',
            store:           store,
            border:          false,
            sortableColumns: false,
            height:          270,
            scroll:          'vertical',
            style: { border: '#BBB 1px solid' },
            columns: [{
                header:       _S('PROMETHEUS', 'COL_NE_TARGET'),
                dataIndex:    'target',
                menuDisabled: true,
                flex:         1
            }, {
                header:       _S('PROMETHEUS', 'COL_NE_SCHEME'),
                dataIndex:    'scheme',
                menuDisabled: true,
                width:        80
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'top',
                items: [{
                    text:    _S('PROMETHEUS', 'BTN_ADD'),
                    handler: function () { fn.showGrafanaJobTargetPopup('add', null, store); }
                }, {
                    text:     _S('PROMETHEUS', 'BTN_MODIFY'),
                    itemId:   'grafanaJobModifyBtn',
                    disabled: true,
                    handler: function () {
                        var sel = grid.getSelectionModel().getSelection();
                        if (sel.length) { fn.showGrafanaJobTargetPopup('modify', sel[0], store); }
                    }
                }, {
                    text:     _S('PROMETHEUS', 'BTN_DELETE'),
                    itemId:   'grafanaJobDeleteBtn',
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
                    grid.down('#grafanaJobModifyBtn').setDisabled(!has);
                    grid.down('#grafanaJobDeleteBtn').setDisabled(!has);
                }
            }
        });

        cardPanel.add(Ext.create('Ext.panel.Panel', {
            cls:        'as-page-panel app-cappysan-prometheus',
            border:     false,
            layout:     'anchor',
            autoScroll: true,
            defaults:   { anchor: '100%' },
            items: [{
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_NODE_EXPORTER_SETTINGS'),
                defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
                items: [{
                    xtype: 'displayfield',
                    value: _S('PROMETHEUS', 'NOTICE_GRAFANA_JOB')
                }, {
                    xtype:      'displayfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_NE_JOB_NAME')),
                    labelWidth: labelWidth,
                    value:      'grafana'
                }]
            }, {
                xtype:    'fieldset',
                title:    _S('PROMETHEUS', 'SECTION_NODE_EXPORTER_TARGETS'),
                defaults: { anchor: '100%' },
                items:    [grid]
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'bottom',
                ui:    'footer',
                items: [
                    { xtype: 'component', flex: 1 },
                    {
                        xtype:   'button',
                        text:    _S('PROMETHEUS', 'BTN_RELOAD'),
                        cls:     'prometheus-btn-white',
                        handler: function () { fn.reloadDaemon(); }
                    },
                    {
                        xtype:   'button',
                        text:    _S('COMMON', 'APPLY'),
                        handler: function () { fn.saveGrafanaJobTab(); }
                    }
                ]
            }]
        }));
    },

    showGrafanaJobTargetPopup: function (mode, record, store) {
        var fn       = this,
            isModify = (mode === 'modify');

        fn.grafanaJobTargetPopup = Ext.create('AS.ARC.msgWindow', {
            parentWin: fn.win,
            title:     isModify ? _S('PROMETHEUS', 'TITLE_MODIFY_TARGET') : _S('PROMETHEUS', 'TITLE_ADD_TARGET'),
            width:     600,
            height:    300,
            iconType:  'info',
            asItems: [{
                xtype:      'textfield',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_NE_TARGET_HOST')),
                itemId:     'grafanaJobPopupTarget',
                labelWidth: 100,
                width:      400,
                emptyText:  _S('PROMETHEUS', 'HINT_NE_TARGET_HOST'),
                value:      isModify ? record.get('target') : ''
            }, {
                xtype:      'combo',
                fieldLabel: AS.ARC.util.fontToBold(_S('PROMETHEUS', 'LABEL_NE_SCHEME')),
                itemId:     'grafanaJobPopupScheme',
                labelWidth: 100,
                width:      400,
                store:      ['http', 'https', 'httpx'],
                editable:   false,
                value:      isModify ? (record.get('scheme') || 'http') : 'http'
            }, {
                xtype:      'displayfield',
                labelWidth: 100,
                hideLabel:  true,
                value:      _S('PROMETHEUS', 'DESC_NE_SCHEME_HTTPX')
            }, {
                xtype:      'displayfield',
                labelWidth: 100,
                hideLabel:  true,
                value:      _S('PROMETHEUS', 'DESC_GRAFANA_PORT')
            }],
            fbar: [{
                text:    _S('COMMON', 'OK'),
                handler: function () {
                    var fld    = fn.grafanaJobTargetPopup.down('#grafanaJobPopupTarget');
                    var scheme = fn.grafanaJobTargetPopup.down('#grafanaJobPopupScheme');
                    if (!fld) { return; }

                    var val = Ext.String.trim(fld.getValue());

                    if (!val || /^https?:\/\//i.test(val)) {
                        fld.markInvalid(_S('PROMETHEUS', 'ERR_TARGET_FORMAT'));
                        return;
                    }

                    if (isModify) {
                        record.set('target', val);
                        record.set('scheme', scheme.getValue());
                    } else {
                        store.add({ target: val, scheme: scheme.getValue() });
                    }
                    fn.grafanaJobTargetPopup.close();
                }
            }, {
                text:    _S('COMMON', 'CANCEL'),
                handler: function () { fn.grafanaJobTargetPopup.close(); }
            }]
        });

        fn.grafanaJobTargetPopup.show();
    },

    saveGrafanaJobTab: function () {
        var fn   = this,
            grid = fn.win.down('#grafanaJobTargetsGrid');

        var httpTargets = [], httpsTargets = [], httpxTargets = [];
        if (grid) {
            grid.getStore().each(function (rec) {
                var t = Ext.String.trim(rec.get('target'));
                if (!t) { return; }
                if (rec.get('scheme') === 'httpx') {
                    httpxTargets.push(t);
                } else if (rec.get('scheme') === 'https') {
                    httpsTargets.push(t);
                } else {
                    httpTargets.push(t);
                }
            });
        }

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set', tab: 'grafana-job' }),
            method: 'post',
            params: {
                http_targets:  httpTargets.join(','),
                https_targets: httpsTargets.join(','),
                httpx_targets: httpxTargets.join(',')
            },
            success: function () {
                fn.win.el.unmask();
                fn.switchTab('grafana-job');
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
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
                region: 'west',
                itemId: 'westPanel',
                cls:    'as-selector-panel',
                border: false,
                width:  190,
                layout: 'fit',
                items:  [fn.getNavGrid()]
            }, {
                region: 'center',
                xtype:  'panel',
                itemId: 'cardPanel',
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
