#!/usr/local/bin/python3
# SPDX-License-Identifier: MIT
"""Prometheus settings of the ADM application, stored in /usr/etc/cappysan.conf.

The file is shared with the other Cappysan packages, only the [PROMETHEUS] and
[PROMETHEUS:TARGETS] sections are changed:

    [PROMETHEUS]
    listen_address = 0.0.0.0:9090
    storage_volume = /volume1
    cmdline_append =
    scrape_interval = 1m
    evaluation_interval = 1m
    scrape_timeout = 10s
    retention_time = 15d
    retention_size = 100GB
    tls = true
    rl_interval =
    rl_burst =

    [PROMETHEUS:TARGETS]
    1 = node-exporter,nas.example.com:9100,https

A target scheme is http, https, or httpx: https without verifying the certificate
of the target.

A missing key is unset: its default value is used. Saving an empty value removes
the key. In prometheus.yml, the unset settings are commented, so that Prometheus
uses its own defaults, except retention_size: the default of the package, 100GB.

The configuration, etc/ in the package folder, is written from the package
templates (prometheus.yml.dist, web.yml.dist, alerts.d/) and the settings, so it
can be recreated after a re-install.

The data is kept in <storage_volume>/.@cappysan-prometheus/data, by default on the
volume where the package is installed, so it survives upgrades and re-installs.
It is never removed.

The certbot deploy hook is registered in the [CERTBOT] section:

    [CERTBOT]
    deploy.prometheus = /usr/local/AppCentral/cappysan-prometheus/CONTROL/certbot-deploy.sh

Usage: settings.py write               write the configuration
       settings.py data-dir            print the data folder
       settings.py secure              chmod 600 the settings file
       settings.py certbot-register    add the certbot deploy hook
       settings.py certbot-unregister  remove the certbot deploy hook
"""
import configparser
import os
import re
import shlex
import shutil
import sys

CONF_FILE    = '/usr/etc/cappysan.conf'
SECTION      = 'PROMETHEUS'
TARGETS      = 'PROMETHEUS:TARGETS'
PKG_DIR      = '/usr/local/AppCentral/cappysan-prometheus'
ETC_DIR      = PKG_DIR + '/etc'
APPCENTRAL   = '/usr/local/AppCentral'
CERTBOT_KEY  = 'deploy.prometheus'
CERTBOT_HOOK = PKG_DIR + '/CONTROL/certbot-deploy.sh'
USER         = 'prometheus'
SCHEMES      = ('http', 'https', 'httpx')
JOB_NAME_RE  = re.compile(r'^[a-z0-9_-]+$')
VOLUME_RE    = re.compile(r'^/volume([0-9]+)$')

DEFAULTS = {
    'listen_address':      '0.0.0.0:9090',
    'storage_volume':      '',
    'cmdline_append':      '',
    'scrape_interval':     '1m',
    'evaluation_interval': '1m',
    'scrape_timeout':      '10s',
    'retention_time':      '',
    'retention_size':      '100GB',
    'tls':                 'true',
    'rl_interval':         '',
    'rl_burst':            '',
}

# Scrape configuration of a job and scheme, in jobs.d/<job>.yml.
# Its targets are in jobs.d/<job>.d/<job>-<scheme>.yml.
SCHEME_TEMPLATE = """
  - job_name: "@JOB@-@SCHEME@"
    metrics_path: /metrics
    scheme: @PROTOCOL@
@TLS@    file_sd_configs:
      - files:
          - "@JOB@.d/@JOB@-@SCHEME@.yml"
    relabel_configs:
      - source_labels: [__address__]
        target_label: instance
        regex: "([^:]+)(:[0-9]+)?"
        replacement: "${1}"
      - target_label: app
        replacement: @JOB@
      - target_label: job
        replacement: @JOB@
"""

TLS_CONFIG = {
    'http':  '',
    'https': '    tls_config:\n      insecure_skip_verify: false\n',
    'httpx': '    tls_config:\n      insecure_skip_verify: true\n',
}


def job_content(job, schemes):
    """Scrape configuration of the schemes of a job that have targets."""
    out = '---\nscrape_configs:'
    for scheme in schemes:
        out += (SCHEME_TEMPLATE.replace('@JOB@', job).replace('@SCHEME@', scheme)
                .replace('@PROTOCOL@', 'http' if scheme == 'http' else 'https')
                .replace('@TLS@', TLS_CONFIG[scheme]))
    return out


# Settings file
# =============
def secure():
    """The file can hold passwords: readable by root only."""
    try:
        os.chmod(CONF_FILE, 0o600)
    except Exception:
        pass


def load():
    secure()
    cp = configparser.RawConfigParser()
    cp.optionxform = str
    try:
        cp.read(CONF_FILE)
    except Exception:
        pass
    return cp


def save(cp):
    os.makedirs(os.path.dirname(CONF_FILE), exist_ok=True)
    tmp = CONF_FILE + '.prometheus.tmp'
    with open(tmp, 'w') as f:
        cp.write(f)
    os.chmod(tmp, 0o600)
    os.replace(tmp, CONF_FILE)


# Volumes
# =======
def volumes():
    """The existing volumes: /volume0, /volume1, ..."""
    found = []
    for name in os.listdir('/'):
        m = VOLUME_RE.match('/' + name)
        if m and os.path.isdir('/' + name):
            found.append((int(m.group(1)), '/' + name))
    return [v for _, v in sorted(found)]


def default_volume():
    """The volume of the packages: /usr/local/AppCentral -> /volumeX/.@plugins/AppCentral"""
    real   = os.path.realpath(APPCENTRAL)
    volume = '/' + real.split('/')[1]
    if not VOLUME_RE.match(volume):
        raise RuntimeError('The packages are not installed on a volume: ' + real)
    return volume


# Values
# ======
def get_all():
    values = dict(DEFAULTS)
    cp = load()
    if cp.has_section(SECTION):
        for key, value in cp.items(SECTION):
            if key in DEFAULTS:
                values[key] = value
    if not values['storage_volume']:
        values['storage_volume'] = default_volume()
    return values


DURATION_RE = re.compile(r'^((\d+)y)?((\d+)w)?((\d+)d)?((\d+)h)?((\d+)m)?((\d+)s)?((\d+)ms)?$')
DURATION_UNITS = (365 * 86400, 7 * 86400, 86400, 3600, 60, 1, 0.001)


def duration(text):
    """Seconds of a Prometheus duration, eg: 1m30s. None when it is not valid."""
    m = DURATION_RE.match(text or '')
    if not text or not m:
        return None
    return sum(int(m.group(2 + 2 * i)) * unit for i, unit in enumerate(DURATION_UNITS) if m.group(2 + 2 * i))


def check_scrape_timeout(values):
    """An error message when the scrape timeout is longer than the scrape interval.
    An unset timeout is lowered by Prometheus to the interval, when needed."""
    for key in ('scrape_interval', 'evaluation_interval', 'scrape_timeout'):
        if values.get(key) and duration(values[key]) is None:
            return 'Invalid duration for %s: %s' % (key, values[key])
    if not values.get('scrape_timeout'):
        return ''
    interval = duration(values.get('scrape_interval') or DEFAULTS['scrape_interval'])
    if duration(values['scrape_timeout']) > interval:
        return 'scrape_timeout cannot be longer than scrape_interval'
    return ''


def get_set():
    """The settings that are set, without the defaults."""
    cp = load()
    if not cp.has_section(SECTION):
        return {}
    return {key: value for key, value in cp.items(SECTION) if key in DEFAULTS and value != ''}


def set_values(updates):
    """Change some settings, an empty value unsets the setting. The other keys and
    sections of the file are kept."""
    cp = load()
    if not cp.has_section(SECTION):
        cp.add_section(SECTION)
    for key, value in updates.items():
        if key not in DEFAULTS:
            continue
        if value == '':
            cp.remove_option(SECTION, key)
        else:
            cp.set(SECTION, key, value)
    save(cp)


def get_targets():
    """[{'job': ..., 'target': ..., 'scheme': ...}], in the file order."""
    cp = load()
    targets = []
    if cp.has_section(TARGETS):
        items = sorted(cp.items(TARGETS), key=lambda kv: int(kv[0]) if kv[0].isdigit() else 0)
        for _, value in items:
            parts = [p.strip() for p in value.split(',')]
            if len(parts) == 3 and JOB_NAME_RE.match(parts[0]) and parts[2] in SCHEMES:
                targets.append({'job': parts[0], 'target': parts[1], 'scheme': parts[2]})
    return targets


def set_targets(targets):
    cp = load()
    if cp.has_section(TARGETS):
        cp.remove_section(TARGETS)
    cp.add_section(TARGETS)
    for i, t in enumerate(targets, 1):
        cp.set(TARGETS, str(i), '%s,%s,%s' % (t['job'], t['target'], t['scheme']))
    save(cp)


def data_dir():
    return get_all()['storage_volume'] + '/.@cappysan-prometheus'


# Configuration
# =============
# Warning at the start of each generated file
HEADER = ('# This file is generated by the Prometheus application of ADM, from its settings.\n'
          '# Do not edit it: changes are overwritten on start, reload and Apply.\n')


def read(path):
    with open(path) as f:
        return f.read()


def write_file(path, content, header=True):
    with open(path, 'w') as f:
        f.write((HEADER if header else '') + content)
    os.chmod(path, 0o640)
    try:
        shutil.chown(path, USER, 'root')
    except Exception:
        pass


def uncomment(text, key, indent, value=None):
    """Uncomment '# key: ...' at the given indentation, and set its value."""
    pattern = re.compile(r'(?m)^# (' + ' ' * indent + re.escape(key) + r':)([ \t]*)([^#\n]*?)([ \t]*#.*)?$')
    if value is None:
        return pattern.sub(lambda m: m.group(1) + m.group(2) + m.group(3) + (m.group(4) or ''), text)
    return pattern.sub(lambda m: '%s %s%s' % (m.group(1), value, m.group(4) or ''), text)


def prometheus_content(values):
    """The settings that are set are uncommented, the others keep the defaults of Prometheus."""
    text = read(PKG_DIR + '/prometheus.yml.dist')
    values = dict(values)
    values.setdefault('retention_size', DEFAULTS['retention_size'])
    if any(values.get(k) for k in ('scrape_interval', 'evaluation_interval', 'scrape_timeout')):
        text = uncomment(text, 'global', 0)
    for key in ('scrape_interval', 'evaluation_interval', 'scrape_timeout'):
        if values.get(key):
            text = uncomment(text, key, 2, values[key])
    if values.get('retention_time') or values.get('retention_size'):
        text = uncomment(text, 'storage', 0)
        text = uncomment(text, 'tsdb', 2)
        text = uncomment(text, 'retention', 4)
    if values.get('retention_time'):
        text = uncomment(text, 'time', 6, values['retention_time'])
    if values.get('retention_size'):
        text = uncomment(text, 'size', 6, values['retention_size'])
    return text


def web_content(values):
    text = read(PKG_DIR + '/web.yml.dist')
    tls  = values['tls'].lower() == 'true'
    for key in ('cert_file', 'key_file'):
        pattern = re.compile(r'(?m)^([ \t]*)#?[ \t]*(' + key + r':[ \t]*.+)$')
        text = pattern.sub(lambda m: m.group(1) + ('' if tls else '# ') + m.group(2), text)
    # Rate limit: commented in the template, each value is only set when it is not empty
    interval, burst = values['rl_interval'].strip(), values['rl_burst'].strip()
    if interval or burst:
        text = re.sub(r'(?m)^# (rate_limit:)', r'\1', text)
    if interval:
        text = re.sub(r'(?m)^#( +interval:\s*)"?[^"\s]*"?', lambda m: m.group(1) + '"%ss"' % interval, text)
    if burst:
        text = re.sub(r'(?m)^#( +burst:\s*)\d+', lambda m: m.group(1) + burst, text)
    return text


def env_content(values):
    """Values used by start-stop.sh"""
    return ''.join('%s=%s\n' % (k, shlex.quote(v)) for k, v in (
        ('LISTEN_ADDRESS',    values['listen_address'] or DEFAULTS['listen_address']),
        ('STORAGE_TSDB_PATH', data_dir() + '/data'),
        ('CMDLINE_APPEND',    values['cmdline_append']),
    ))


def write():
    """Write etc/: prometheus.yml, web.yml, env, alerts.d/ and jobs.d/."""
    values = get_all()
    if os.path.isdir(ETC_DIR):
        shutil.rmtree(ETC_DIR)
    os.makedirs(ETC_DIR + '/jobs.d')
    write_file(ETC_DIR + '/prometheus.yml', prometheus_content(get_set()))
    write_file(ETC_DIR + '/web.yml', web_content(values))
    write_file(ETC_DIR + '/env', env_content(values))
    os.makedirs(ETC_DIR + '/alerts.d')
    for name in sorted(os.listdir(PKG_DIR + '/alerts.d')):
        write_file(ETC_DIR + '/alerts.d/' + name, read(PKG_DIR + '/alerts.d/' + name), name.endswith('.yml'))

    grouped = {}
    for t in get_targets():
        grouped.setdefault(t['job'], {s: [] for s in SCHEMES})[t['scheme']].append(t['target'])
    # Only the schemes with targets: no empty file
    for job, by_scheme in sorted(grouped.items()):
        schemes = [scheme for scheme in SCHEMES if by_scheme[scheme]]
        os.makedirs(ETC_DIR + '/jobs.d/%s.d' % job)
        write_file(ETC_DIR + '/jobs.d/%s.yml' % job, job_content(job, schemes))
        for scheme in schemes:
            lines = ['---\n', '- targets:\n'] + ['    - "%s"\n' % t for t in by_scheme[scheme]]
            write_file(ETC_DIR + '/jobs.d/%s.d/%s-%s.yml' % (job, job, scheme), ''.join(lines))

    for root, dirs, files in os.walk(ETC_DIR):
        for d in [root] + [os.path.join(root, n) for n in dirs + files]:
            try:
                shutil.chown(d, USER, 'root')
            except Exception:
                pass


# Certbot
# =======
def certbot_register(register=True):
    cp = load()
    if register:
        if not cp.has_section('CERTBOT'):
            cp.add_section('CERTBOT')
        if cp.has_option('CERTBOT', CERTBOT_KEY) and cp.get('CERTBOT', CERTBOT_KEY) == CERTBOT_HOOK:
            return
        cp.set('CERTBOT', CERTBOT_KEY, CERTBOT_HOOK)
    else:
        if not cp.has_section('CERTBOT') or not cp.has_option('CERTBOT', CERTBOT_KEY):
            return
        cp.remove_option('CERTBOT', CERTBOT_KEY)
    save(cp)


if __name__ == '__main__':
    try:
        if sys.argv[1:] == ['write']:
            write()
        elif sys.argv[1:] == ['data-dir']:
            print(data_dir())
        elif sys.argv[1:] == ['secure']:
            secure()
        elif sys.argv[1:] == ['certbot-register']:
            certbot_register(True)
        elif sys.argv[1:] == ['certbot-unregister']:
            certbot_register(False)
        else:
            sys.stderr.write(__doc__)
            sys.exit(2)
    except RuntimeError as e:
        sys.stderr.write(str(e) + '\n')
        sys.exit(1)
