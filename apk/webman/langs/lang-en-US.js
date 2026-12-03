/* _AS_STRINGS */
_AS_STRINGS = {};

/*PROMETHEUS*/
_AS_STRINGS.PROMETHEUS = {};
_AS_STRINGS.PROMETHEUS.APP_TITLE        = 'Prometheus';
_AS_STRINGS.PROMETHEUS.TAB_SETTINGS     = 'Settings';
_AS_STRINGS.PROMETHEUS.TAB_GENERAL      = 'General';
_AS_STRINGS.PROMETHEUS.TAB_PROMETHEUS   = 'Prometheus';
_AS_STRINGS.PROMETHEUS.TAB_WEB_CONFIGURATION = 'Web Configuration';
_AS_STRINGS.PROMETHEUS.SECTION_INFORMATION  = 'Information';
_AS_STRINGS.PROMETHEUS.SECTION_CONFIGURATION = 'Configuration';
_AS_STRINGS.PROMETHEUS.SECTION_GLOBAL   = 'Global';
_AS_STRINGS.PROMETHEUS.SECTION_STORAGE  = 'Storage';
_AS_STRINGS.PROMETHEUS.LABEL_LISTEN_ADDRESS  = 'Listen address';
_AS_STRINGS.PROMETHEUS.LABEL_TSDB_SIZE       = 'TSDB size';
_AS_STRINGS.PROMETHEUS.LABEL_STORAGE_VOLUME  = 'Storage volume';
_AS_STRINGS.PROMETHEUS.VOLUME_DEFAULT        = '{0} (default)';
_AS_STRINGS.PROMETHEUS.DESC_STORAGE_VOLUME   = 'Changing the volume starts with empty data: the data of the previous volume is not migrated.';
_AS_STRINGS.PROMETHEUS.VOLUME_USAGE          = '{0} used / {1}';
_AS_STRINGS.PROMETHEUS.LABEL_CMDLINE_APPEND  = 'Extra command line flags';
_AS_STRINGS.PROMETHEUS.LABEL_SCRAPE_INTERVAL     = 'scrape_interval';
_AS_STRINGS.PROMETHEUS.LABEL_EVALUATION_INTERVAL = 'evaluation_interval';
_AS_STRINGS.PROMETHEUS.LABEL_SCRAPE_TIMEOUT      = 'scrape_timeout';
_AS_STRINGS.PROMETHEUS.ERR_DURATION              = 'Enter a duration, e.g. 1m30s';
_AS_STRINGS.PROMETHEUS.ERR_SCRAPE_TIMEOUT        = 'scrape_timeout cannot be longer than scrape_interval';

/* Web Configuration tab */
_AS_STRINGS.PROMETHEUS.SECTION_TLS        = 'TLS';
_AS_STRINGS.PROMETHEUS.LABEL_ENABLE_TLS   = 'Enable TLS';
_AS_STRINGS.PROMETHEUS.SECTION_RATE_LIMIT = 'Rate Limit';
_AS_STRINGS.PROMETHEUS.LABEL_RL_INTERVAL  = 'Interval';
_AS_STRINGS.PROMETHEUS.HELP_RL_INTERVAL   = 'Time interval between two requests, set to 0 to disable rate limiter';
_AS_STRINGS.PROMETHEUS.LABEL_RL_BURST     = 'Burst';
_AS_STRINGS.PROMETHEUS.HELP_RL_BURST      = 'Permits a burst of &lt;int&gt; requests';

/* Exporters tab */
_AS_STRINGS.PROMETHEUS.TAB_EXPORTERS          = 'Exporters';
_AS_STRINGS.PROMETHEUS.SECTION_TARGETS        = 'Targets';
_AS_STRINGS.PROMETHEUS.COL_JOB_NAME           = 'Job Name';
_AS_STRINGS.PROMETHEUS.COL_NE_TARGET          = 'Target';
_AS_STRINGS.PROMETHEUS.COL_NE_SCHEME          = 'Scheme';
_AS_STRINGS.PROMETHEUS.LABEL_JOB_NAME         = 'Job Name';
_AS_STRINGS.PROMETHEUS.HINT_JOB_NAME          = 'e.g. node-exporter';
_AS_STRINGS.PROMETHEUS.ERR_JOB_NAME           = 'Use lowercase letters, digits, dashes and underscores only';
_AS_STRINGS.PROMETHEUS.LABEL_NE_TARGET_HOST   = 'Target';
_AS_STRINGS.PROMETHEUS.HINT_NE_TARGET_HOST    = 'hostname:port';
_AS_STRINGS.PROMETHEUS.ERR_TARGET_FORMAT      = 'Enter a valid target: hostname:port (no http:// prefix)';
_AS_STRINGS.PROMETHEUS.LABEL_NE_SCHEME        = 'Scheme';
_AS_STRINGS.PROMETHEUS.LABEL_TLS_VERIFY       = 'Verify the certificate of the destination';
_AS_STRINGS.PROMETHEUS.SCHEME_HTTPS_NO_VERIFY = 'https (not verified)';
_AS_STRINGS.PROMETHEUS.HEALTH_UP              = 'Up';
_AS_STRINGS.PROMETHEUS.HEALTH_DOWN            = 'Down';
_AS_STRINGS.PROMETHEUS.HEALTH_UNKNOWN         = 'Unknown';
_AS_STRINGS.PROMETHEUS.BTN_ADD                = 'Add';
_AS_STRINGS.PROMETHEUS.BTN_MODIFY             = 'Modify';
_AS_STRINGS.PROMETHEUS.BTN_DELETE             = 'Delete';
_AS_STRINGS.PROMETHEUS.TITLE_ADD_TARGET       = 'Add Target';
_AS_STRINGS.PROMETHEUS.TITLE_MODIFY_TARGET    = 'Modify Target';

/* Uptime */
_AS_STRINGS.PROMETHEUS.LABEL_UPTIME      = 'Prometheus uptime:';
_AS_STRINGS.PROMETHEUS.STATUS_DOWN       = 'Down';
_AS_STRINGS.PROMETHEUS.STATUS_RESTARTING = 'Restarting...';
