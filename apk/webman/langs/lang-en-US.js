/* _AS_STRINGS */
_AS_STRINGS = {};

/*PROMETHEUS*/
_AS_STRINGS.PROMETHEUS = {};
_AS_STRINGS.PROMETHEUS.APP_TITLE        = 'Prometheus';
_AS_STRINGS.PROMETHEUS.TAB_SETTINGS     = 'Settings';
_AS_STRINGS.PROMETHEUS.TAB_PROMETHEUS   = 'Prometheus';
_AS_STRINGS.PROMETHEUS.TAB_WEB_CONFIGURATION = 'Web configuration';
_AS_STRINGS.PROMETHEUS.TAB_APACHE       = 'Apache';
_AS_STRINGS.PROMETHEUS.SECTION_LINK     = 'Link';
_AS_STRINGS.PROMETHEUS.SECTION_INFORMATION  = 'Information';
_AS_STRINGS.PROMETHEUS.SECTION_CONFIGURATION = 'Configuration';
_AS_STRINGS.PROMETHEUS.SECTION_GLOBAL   = 'Global';
_AS_STRINGS.PROMETHEUS.SECTION_STORAGE  = 'Storage';
_AS_STRINGS.PROMETHEUS.SECTION_APACHE_SETTINGS = 'Settings';
_AS_STRINGS.PROMETHEUS.LABEL_LISTEN_ADDRESS  = 'Listen address';
_AS_STRINGS.PROMETHEUS.LABEL_TSDB_SIZE       = 'TSDB size';
_AS_STRINGS.PROMETHEUS.LABEL_TSDB_PATH       = 'Storage path';
_AS_STRINGS.PROMETHEUS.LABEL_CMDLINE_APPEND  = 'Extra command line flags';
_AS_STRINGS.PROMETHEUS.LABEL_SCRAPE_INTERVAL     = 'scrape_interval';
_AS_STRINGS.PROMETHEUS.LABEL_EVALUATION_INTERVAL = 'evaluation_interval';
_AS_STRINGS.PROMETHEUS.LABEL_SCRAPE_TIMEOUT      = 'scrape_timeout';
_AS_STRINGS.PROMETHEUS.LINK_OPEN        = 'Open Prometheus web interface';
_AS_STRINGS.PROMETHEUS.LINK_OVERRIDE_LABEL = 'URL override';
_AS_STRINGS.PROMETHEUS.LINK_OVERRIDE_DESC  = 'This setting enables you to specify a canonical URL to quickly open the Prometheus interface. If empty, it will be calculated from other values.';
_AS_STRINGS.PROMETHEUS.BTN_RESTART      = 'Restart';
_AS_STRINGS.PROMETHEUS.BTN_RELOAD       = 'Reload';

/* Web Configuration tab */
_AS_STRINGS.PROMETHEUS.SECTION_TLS        = 'TLS';
_AS_STRINGS.PROMETHEUS.LABEL_ENABLE_TLS   = 'Enable TLS';
_AS_STRINGS.PROMETHEUS.SECTION_RATE_LIMIT = 'Rate Limit';
_AS_STRINGS.PROMETHEUS.LABEL_RL_INTERVAL  = 'Interval';
_AS_STRINGS.PROMETHEUS.HELP_RL_INTERVAL   = 'Time interval between two requests, set to 0 to disable rate limiter';
_AS_STRINGS.PROMETHEUS.LABEL_RL_BURST     = 'Burst';
_AS_STRINGS.PROMETHEUS.HELP_RL_BURST      = 'Permits a burst of &lt;int&gt; requests';

/* Apache tab */
_AS_STRINGS.PROMETHEUS.NOTICE_HOSTS_PERSISTENCE = '<strong>Notice:</strong> /etc/hosts entries can be configured with the cappysan-persistence package.';
_AS_STRINGS.PROMETHEUS.NOTICE_APACHE_SITES = '<strong>Notice:</strong> Apache sites can be configured with the cappysan-apache package.';
_AS_STRINGS.PROMETHEUS.APACHE_NOT_IMPLEMENTED = 'Apache configuration is not available. This feature requires the cappysan-apache package.';
_AS_STRINGS.PROMETHEUS.LABEL_APACHE_HOSTNAME = 'Hostname';
_AS_STRINGS.PROMETHEUS.LABEL_APACHE_FQDN = 'Server FQDN';
_AS_STRINGS.PROMETHEUS.LABEL_APACHE_PLACEHOLDERS = 'Available placeholders: ${hostname}, ${domain}';
_AS_STRINGS.PROMETHEUS.LABEL_APACHE_REDIRECT = 'HTTP redirection';
_AS_STRINGS.PROMETHEUS.LABEL_APACHE_PROXY_TO = 'HTTPS proxy';

/* Node Exporter tab */
_AS_STRINGS.PROMETHEUS.TAB_NODE_EXPORTER              = 'node-exporter';
_AS_STRINGS.PROMETHEUS.TAB_PROMETHEUS_JOB             = 'prometheus';
_AS_STRINGS.PROMETHEUS.TAB_GRAFANA_JOB                = 'grafana';
_AS_STRINGS.PROMETHEUS.SECTION_NODE_EXPORTER_SETTINGS = 'Settings';
_AS_STRINGS.PROMETHEUS.SECTION_NODE_EXPORTER_TARGETS  = 'Targets';
_AS_STRINGS.PROMETHEUS.LABEL_NE_JOB_NAME              = 'job_name';
_AS_STRINGS.PROMETHEUS.LABEL_NE_METRICS_PATH          = 'metrics_path';
_AS_STRINGS.PROMETHEUS.LABEL_NE_SCHEME                = 'scheme';
_AS_STRINGS.PROMETHEUS.LABEL_NE_INSECURE_SKIP_VERIFY  = 'tls_config.insecure_skip_verify';
_AS_STRINGS.PROMETHEUS.COL_NE_TARGET                  = 'Target';
_AS_STRINGS.PROMETHEUS.COL_NE_SCHEME                  = 'Scheme';
_AS_STRINGS.PROMETHEUS.LABEL_NE_SCHEME                = 'Scheme';
_AS_STRINGS.PROMETHEUS.DESC_NE_SCHEME_HTTPX            = 'httpx is a placeholder for https but does not check certificate validity';
_AS_STRINGS.PROMETHEUS.DESC_NE_PORT                    = 'The default port for node-exporter is 9100';
_AS_STRINGS.PROMETHEUS.DESC_PROM_PORT                  = 'The default port for prometheus is 9090';
_AS_STRINGS.PROMETHEUS.DESC_GRAFANA_PORT               = 'The default port for grafana is 3000';
_AS_STRINGS.PROMETHEUS.BTN_ADD                        = 'Add';
_AS_STRINGS.PROMETHEUS.BTN_MODIFY                     = 'Modify';
_AS_STRINGS.PROMETHEUS.BTN_DELETE                     = 'Delete';
_AS_STRINGS.PROMETHEUS.TITLE_ADD_TARGET               = 'Add Target';
_AS_STRINGS.PROMETHEUS.TITLE_MODIFY_TARGET            = 'Modify Target';
_AS_STRINGS.PROMETHEUS.LABEL_NE_TARGET_HOST           = 'Target';
_AS_STRINGS.PROMETHEUS.HINT_NE_TARGET_HOST            = 'hostname:port (e.g. nas.example.com:9100)';
_AS_STRINGS.PROMETHEUS.ERR_TARGET_FORMAT              = 'Enter a valid target: hostname:port (no http:// prefix)';
_AS_STRINGS.PROMETHEUS.HINT_PROM_TARGET_HOST          = 'hostname (e.g. prometheus.example.com)';
_AS_STRINGS.PROMETHEUS.ERR_PROM_TARGET_FORMAT         = 'Enter a valid hostname (no http:// prefix, no port)';
_AS_STRINGS.PROMETHEUS.NOTICE_NODE_EXPORTER_JOB       = 'This job monitors node resources';
_AS_STRINGS.PROMETHEUS.NOTICE_PROMETHEUS_JOB          = 'This job monitors Prometheus itself';
_AS_STRINGS.PROMETHEUS.NOTICE_GRAFANA_JOB             = 'This job monitors Grafana itself';
