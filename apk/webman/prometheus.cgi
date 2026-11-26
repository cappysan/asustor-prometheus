#!/usr/local/bin/python3
# Prometheus UI CGI
# SPDX-License-Identifier: MIT
import configparser
import json
import os
import re
import socket
import subprocess
import sys
from urllib.parse import parse_qs

CFG_DIR = os.environ.get('APKG_CFG_DIR') or '/share/Configuration/prometheus'
ENV_FILE = os.path.join(CFG_DIR, 'env')
PROMETHEUS_YML = os.path.join(CFG_DIR, 'prometheus.yml')
WEB_YML = os.path.join(CFG_DIR, 'web.yml')

APACHE_SITES_AVAILABLE = os.path.join(CFG_DIR, 'deps.d', 'apache', 'sites-available')
APACHE_SITES_ENABLED = os.path.join(CFG_DIR, 'deps.d', 'apache', 'sites-enabled')
APACHE_CONF_AVAILABLE = os.path.join(APACHE_SITES_AVAILABLE, 'prometheus.conf')
APACHE_CONF_ENABLED = os.path.join(APACHE_SITES_ENABLED, 'prometheus.conf')
APACHE_TEMPLATE = '/usr/local/AppCentral/cappysan-prometheus/CONTROL/apache.conf'
APACHE_START_STOP = '/usr/local/AppCentral/cappysan-apache/CONTROL/start-stop.sh'

JOBS_D = os.path.join(CFG_DIR, 'jobs.d')
JOB_NAME_RE = re.compile(r'^[a-z0-9_-]+$')
SCHEMES = ('http', 'https', 'httpx')

# Scrape configuration written to jobs.d/<job>.yml when a new job is added.
# Targets are read from jobs.d/<job>.d/<job>-<scheme>.yml.
JOB_TEMPLATE = """---
scrape_configs:
  - job_name: "@JOB@-http"
    metrics_path: /metrics
    scheme: http
    file_sd_configs:
      - files:
          - "@JOB@.d/@JOB@-http.yml"
    relabel_configs: &instance_relabel
      - source_labels: [__address__]
        target_label: instance
        regex: "([^:]+)(:[0-9]+)?"
        replacement: "${1}"
      - target_label: app
        replacement: @JOB@
      - target_label: job
        replacement: @JOB@

  - job_name: "@JOB@-https"
    metrics_path: /metrics
    scheme: https
    tls_config:
      insecure_skip_verify: false
    file_sd_configs:
      - files:
          - "@JOB@.d/@JOB@-https.yml"
    relabel_configs: *instance_relabel

  - job_name: "@JOB@-httpx"
    metrics_path: /metrics
    scheme: https
    tls_config:
      insecure_skip_verify: true
    file_sd_configs:
      - files:
          - "@JOB@.d/@JOB@-httpx.yml"
    relabel_configs: *instance_relabel
"""

START_STOP = '/usr/local/AppCentral/cappysan-prometheus/CONTROL/start-stop.sh'


def get_params():
    body = ''
    if os.environ.get('REQUEST_METHOD') == 'POST':
        try:
            length = int(os.environ.get('CONTENT_LENGTH', 0))
        except ValueError:
            length = 0
        if length > 0:
            body = sys.stdin.read(length)
    query = os.environ.get('QUERY_STRING', '')
    params = parse_qs(query + '&' + body, keep_blank_values=True)
    return {k: v[0] for k, v in params.items()}


def param(params, name, default=''):
    return params.get(name, default)


def respond(data):
    print('Content-Type: application/json\r\n\r\n', end='')
    print(json.dumps(data), end='', flush=True)


def read_env(path):
    data = {}
    try:
        with open(path) as f:
            for line in f:
                s = line.strip()
                if not s or s.startswith('#'):
                    continue
                m = re.match(r'^\s*export\s+([A-Za-z0-9_]+)\s*=\s*(.*)$', line)
                if not m:
                    m = re.match(r'^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$', line)
                if m:
                    key = m.group(1)
                    val = m.group(2).strip().strip("'").strip('"')
                    data[key] = val
    except Exception:
        pass
    return data


def give_to_prometheus(path):
    """Give a new file or folder the owner of the configuration folder,
    so that the prometheus daemon can read it."""
    try:
        st = os.stat(CFG_DIR)
        os.chown(path, st.st_uid, st.st_gid)
    except Exception:
        pass


def write_targets(path, targets):
    out = ['---\n', '- targets:\n']
    for t in targets:
        out.append('    - "%s"\n' % t)
    with open(path, 'w') as f:
        f.writelines(out)
    try:
        os.chmod(path, 0o640)
    except Exception:
        pass
    give_to_prometheus(path)


def parse_targets(path, scheme=None):
    targets = []
    try:
        with open(path) as f:
            for line in f:
                m = re.match(r'^\s+-\s+"([^"]+)"', line)
                if m:
                    if scheme is not None:
                        targets.append({'target': m.group(1), 'scheme': scheme})
                    else:
                        targets.append(m.group(1))
    except Exception:
        pass
    return targets


# --- get handlers ---------------------------------------------------------

def get_settings():
    d = read_env(ENV_FILE)
    tsdb_path = d.get('STORAGE_TSDB_PATH', '/share/Configuration/prometheus/data')

    tsdb_size_bytes = 0
    try:
        out = subprocess.check_output(['du', '-sb', tsdb_path], stderr=subprocess.DEVNULL)
        tsdb_size_bytes = int(out.split()[0])
    except Exception:
        tsdb_size_bytes = 0

    hostname = ''
    fqdn = ''
    try:
        hostname = socket.gethostname()
        fqdn = socket.getfqdn()
    except Exception:
        pass

    lan_ips = {'lan1': '', 'lan2': ''}
    default_gateway = ''
    try:
        with open('/etc/nas.conf') as f:
            raw = '[__root__]\n' + f.read()
        cp = configparser.RawConfigParser()
        cp.read_string(raw)
        for s in cp.sections():
            if s.lower() == 'network':
                for k, v in cp.items(s):
                    k_lower = k.lower()
                    if k_lower in ('lan1ip', 'lan1_ip'):
                        lan_ips['lan1'] = v.strip()
                    if k_lower in ('lan2ip', 'lan2_ip'):
                        lan_ips['lan2'] = v.strip()
                    if k_lower in ('defaultgateway', 'default_gateway'):
                        default_gateway = v.strip()
    except Exception:
        pass

    gateway_ip = ''
    if default_gateway and default_gateway in lan_ips:
        gateway_ip = lan_ips[default_gateway]

    return {
        'success': True,
        'listen_address': d.get('LISTEN_ADDRESS', '0.0.0.0:9090'),
        'storage_tsdb_path': tsdb_path,
        'tsdb_size_bytes': tsdb_size_bytes,
        'cmdline_append': d.get('CMDLINE_APPEND', ''),
        'web_url_override': d.get('WEB_URL_OVERRIDE', ''),
        'apache_proxy_enabled': os.path.isfile(APACHE_CONF_AVAILABLE),
        'hostname': hostname,
        'fqdn': fqdn,
        'lan_ips': lan_ips,
        'gateway_ip': gateway_ip,
    }


def get_prometheus():
    try:
        with open(PROMETHEUS_YML) as f:
            text = f.read()
    except Exception:
        text = ''

    def find_scalar(key, indent):
        pattern = r'(?m)^' + (' ' * indent) + re.escape(key) + r':[ \t]*(\S+)'
        m = re.search(pattern, text)
        return m.group(1) if m else ''

    return {
        'success': True,
        'scrape_interval': find_scalar('scrape_interval', 2) or '15s',
        'evaluation_interval': find_scalar('evaluation_interval', 2) or '15s',
        'scrape_timeout': find_scalar('scrape_timeout', 2) or '10s',
        'retention_time': find_scalar('time', 6) or '15d',
        'retention_size': find_scalar('size', 6) or '100GB',
    }


def get_web_configuration():
    try:
        with open(WEB_YML) as f:
            content = f.read()
    except Exception:
        content = ''

    cert_uncommented = bool(re.search(r'(?m)^[ \t]+cert_file:', content))
    key_uncommented = bool(re.search(r'(?m)^[ \t]+key_file:', content))
    tls_enabled = cert_uncommented and key_uncommented

    rl_interval = 1
    m = re.search(r'(?m)^\s*interval:\s*"?(\d+)', content)
    if m:
        rl_interval = int(m.group(1))

    rl_burst = 20
    m = re.search(r'(?m)^\s*burst:\s*(\d+)', content)
    if m:
        rl_burst = int(m.group(1))

    return {'success': True, 'tls_enabled': tls_enabled, 'rl_interval': rl_interval, 'rl_burst': rl_burst}


def get_apache():
    hostname = 'prometheus'
    fqdn = '${hostname}.${domain}'
    redirect = 'https://${server_fqdn}/'
    proxy_to = 'https://127.0.0.1:9090/'

    if os.path.isfile(APACHE_CONF_AVAILABLE):
        try:
            with open(APACHE_CONF_AVAILABLE) as f:
                for line in f:
                    if line.startswith('Define hostname '):
                        hostname = line[len('Define hostname '):].strip()
                    elif line.startswith('Define server_fqdn '):
                        fqdn = line[len('Define server_fqdn '):].strip()
                    elif line.startswith('Define redirect_to '):
                        redirect = line[len('Define redirect_to '):].strip()
                    elif line.startswith('Define proxy_to '):
                        proxy_to = line[len('Define proxy_to '):].strip()
        except Exception:
            pass

    return {
        'success': True,
        'apache_hostname': hostname,
        'apache_fqdn': fqdn,
        'apache_redirect_to': redirect,
        'apache_proxy_to': proxy_to,
    }


def job_paths(job):
    job_d = os.path.join(JOBS_D, job + '.d')
    return (
        os.path.join(JOBS_D, job + '.yml'),
        job_d,
        {scheme: os.path.join(job_d, '%s-%s.yml' % (job, scheme)) for scheme in SCHEMES},
    )


def list_jobs():
    """Jobs managed by the Exporters tab: jobs.d/<job>.yml with a jobs.d/<job>.d/ folder."""
    jobs = []
    try:
        for name in sorted(os.listdir(JOBS_D)):
            if not name.endswith('.yml'):
                continue
            job = name[:-len('.yml')]
            if JOB_NAME_RE.match(job) and os.path.isdir(os.path.join(JOBS_D, job + '.d')):
                jobs.append(job)
    except Exception:
        pass
    return jobs


def get_exporters():
    targets = []
    for job in list_jobs():
        _, _, files = job_paths(job)
        for scheme in SCHEMES:
            for target in parse_targets(files[scheme]):
                targets.append({'job': job, 'target': target, 'scheme': scheme})
    return {'success': True, 'targets': targets}


# --- set handlers ----------------------------------------------------------

def set_settings(params):
    os.makedirs(CFG_DIR, exist_ok=True)

    updates = {
        'LISTEN_ADDRESS': param(params, 'listen_address', '0.0.0.0:9090'),
        'STORAGE_TSDB_PATH': param(params, 'storage_tsdb_path', '/share/Configuration/prometheus/data'),
        'CMDLINE_APPEND': param(params, 'cmdline_append'),
        'WEB_URL_OVERRIDE': param(params, 'web_url_override'),
    }

    try:
        with open(ENV_FILE) as f:
            lines = f.readlines()
    except Exception:
        lines = []

    seen = set()

    def render(key, val):
        return '%s="%s"\n' % (key, val)

    out = []
    for line in lines:
        m = re.match(r'^\s*([A-Za-z0-9_]+)\s*=', line)
        if m and m.group(1) in updates:
            key = m.group(1)
            out.append(render(key, updates[key]))
            seen.add(key)
        else:
            out.append(line)

    for key, val in updates.items():
        if key not in seen:
            if out and not out[-1].endswith('\n'):
                out[-1] = out[-1] + '\n'
            out.append(render(key, val))

    with open(ENV_FILE, 'w') as f:
        f.writelines(out)
    try:
        os.chmod(ENV_FILE, 0o640)
    except Exception:
        pass

    return {'success': True}


def set_prometheus(params):
    os.makedirs(CFG_DIR, exist_ok=True)

    scrape_interval = param(params, 'scrape_interval') or '15s'
    evaluation_interval = param(params, 'evaluation_interval') or '15s'
    scrape_timeout = param(params, 'scrape_timeout') or '10s'
    retention_time = param(params, 'retention_time') or '15d'
    retention_size = param(params, 'retention_size') or '100GB'

    try:
        with open(PROMETHEUS_YML) as f:
            lines = f.readlines()
    except Exception:
        lines = []

    def rewrite_scalar(lines, key, indent, value):
        prefix = ' ' * indent + key + ':'
        pattern = re.compile(r'^' + re.escape(prefix) + r'[ \t]*(\S+)(.*)$')
        out = []
        for line in lines:
            m = pattern.match(line)
            if m:
                trailing = m.group(2).rstrip('\n')
                stripped = trailing.strip()
                if not stripped.startswith('#'):
                    trailing = ''
                out.append('%s %s%s\n' % (prefix, value, trailing))
            else:
                out.append(line)
        return out

    lines = rewrite_scalar(lines, 'scrape_interval', 2, scrape_interval)
    lines = rewrite_scalar(lines, 'evaluation_interval', 2, evaluation_interval)
    lines = rewrite_scalar(lines, 'scrape_timeout', 2, scrape_timeout)
    lines = rewrite_scalar(lines, 'time', 6, retention_time)
    lines = rewrite_scalar(lines, 'size', 6, retention_size)

    with open(PROMETHEUS_YML, 'w') as f:
        f.writelines(lines)
    try:
        os.chmod(PROMETHEUS_YML, 0o640)
    except Exception:
        pass

    return {'success': True}


def set_web_configuration(params):
    os.makedirs(CFG_DIR, exist_ok=True)

    tls_enabled = param(params, 'tls_enabled', '1') == '1'
    try:
        rl_interval = int(param(params, 'rl_interval', '1'))
    except ValueError:
        rl_interval = 1
    try:
        rl_burst = int(param(params, 'rl_burst', '20'))
    except ValueError:
        rl_burst = 20

    try:
        with open(WEB_YML) as f:
            content = f.read()
    except Exception:
        content = ''

    def toggle_tls_line(content, key, enabled):
        pattern = re.compile(r'(?m)^([ \t]*)#?([ \t]*)(' + re.escape(key) + r':[ \t]*.+)$')

        def replacer(m):
            indent = m.group(1) + m.group(2)
            rest = m.group(3)
            return indent + rest if enabled else indent + '# ' + rest

        return pattern.sub(replacer, content)

    content = toggle_tls_line(content, 'cert_file', tls_enabled)
    content = toggle_tls_line(content, 'key_file', tls_enabled)

    content = re.sub(
        r'(?m)^(\s*interval:\s*)"?\d+s?"?',
        lambda m: m.group(1) + ('"%ds"' % rl_interval if rl_interval > 0 else '"0"'),
        content,
    )
    content = re.sub(
        r'(?m)^(\s*burst:\s*)\d+',
        lambda m: m.group(1) + str(rl_burst),
        content,
    )

    with open(WEB_YML, 'w') as f:
        f.write(content)
    try:
        os.chmod(WEB_YML, 0o640)
    except Exception:
        pass

    return {'success': True}


def set_apache(params):
    apache_hostname = param(params, 'apache_hostname') or 'prometheus'
    apache_fqdn = param(params, 'apache_fqdn') or '${hostname}.${domain}'
    apache_redirect = param(params, 'apache_redirect_to') or 'https://${server_fqdn}/'
    apache_proxy_to = param(params, 'apache_proxy_to') or 'https://127.0.0.1:9090/'

    os.makedirs(APACHE_SITES_AVAILABLE, exist_ok=True)
    if not os.path.isfile(APACHE_CONF_AVAILABLE) and os.path.isfile(APACHE_TEMPLATE):
        with open(APACHE_TEMPLATE) as src, open(APACHE_CONF_AVAILABLE, 'w') as dst:
            dst.write(src.read())

    try:
        with open(APACHE_CONF_AVAILABLE) as f:
            lines = f.readlines()
    except Exception:
        lines = []

    out = []
    for line in lines:
        if line.startswith('Define hostname '):
            out.append('Define hostname    %s\n' % apache_hostname)
        elif line.startswith('Define server_fqdn '):
            out.append('Define server_fqdn %s\n' % apache_fqdn)
        elif line.startswith('Define redirect_to '):
            out.append('Define redirect_to %s\n' % apache_redirect)
        elif line.startswith('Define proxy_to '):
            out.append('Define proxy_to %s\n' % apache_proxy_to)
        else:
            out.append(line)

    with open(APACHE_CONF_AVAILABLE, 'w') as f:
        f.writelines(out)

    os.makedirs(APACHE_SITES_ENABLED, exist_ok=True)
    try:
        os.remove(APACHE_CONF_ENABLED)
    except Exception:
        pass
    try:
        os.symlink('../sites-available/prometheus.conf', APACHE_CONF_ENABLED)
    except Exception:
        pass

    if not os.path.isfile(APACHE_START_STOP):
        return {'success': True, 'warning': 'cappysan-apache package is not installed.'}

    try:
        subprocess.run([APACHE_START_STOP, 'reload'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    except Exception:
        return {'success': True, 'warning': 'Failed to reload cappysan-apache.'}

    return {'success': True}


def set_exporters(params):
    try:
        rows = json.loads(param(params, 'targets') or '[]')
    except ValueError:
        return {'success': False, 'error_msg': 'Invalid targets'}

    grouped = {}
    for row in rows:
        job = str(row.get('job', '')).strip().lower()
        target = str(row.get('target', '')).strip()
        scheme = str(row.get('scheme', '')).strip()

        if not JOB_NAME_RE.match(job):
            return {'success': False, 'error_msg': 'Invalid job name: %s' % job}
        if not target or re.search(r'[\s"\'\\]', target) or re.match(r'^https?://', target, re.IGNORECASE):
            return {'success': False, 'error_msg': 'Invalid target: %s' % target}
        if scheme not in SCHEMES:
            return {'success': False, 'error_msg': 'Invalid scheme: %s' % scheme}

        grouped.setdefault(job, {s: [] for s in SCHEMES})[scheme].append(target)

    # Jobs without targets anymore keep their files, with empty target lists.
    for job in set(list_jobs()) | set(grouped):
        job_yml, job_d, files = job_paths(job)
        os.makedirs(job_d, exist_ok=True)
        give_to_prometheus(job_d)
        if not os.path.isfile(job_yml):
            with open(job_yml, 'w') as f:
                f.write(JOB_TEMPLATE.replace('@JOB@', job))
            try:
                os.chmod(job_yml, 0o640)
            except Exception:
                pass
        give_to_prometheus(job_yml)
        targets = grouped.get(job, {s: [] for s in SCHEMES})
        for scheme in SCHEMES:
            write_targets(files[scheme], targets[scheme])

    return {'success': True}


def restart():
    subprocess.Popen([START_STOP, 'restart'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True)
    return {'success': True}


def reload():
    subprocess.Popen([START_STOP, 'reload'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True)
    return {'success': True}


GET_HANDLERS = {
    'settings': get_settings,
    'prometheus': get_prometheus,
    'web-configuration': get_web_configuration,
    'apache': get_apache,
    'exporters': get_exporters,
}

SET_HANDLERS = {
    'settings': set_settings,
    'prometheus': set_prometheus,
    'web-configuration': set_web_configuration,
    'apache': set_apache,
    'exporters': set_exporters,
}


PARAMS = get_params()
ACT = param(PARAMS, 'act')
TAB = param(PARAMS, 'tab')

if ACT == 'get':
    respond(GET_HANDLERS[TAB]() if TAB in GET_HANDLERS else {'success': True})

elif ACT == 'set':
    respond(SET_HANDLERS[TAB](PARAMS) if TAB in SET_HANDLERS else {'success': True})

elif ACT == 'restart':
    respond(restart())

elif ACT == 'reload':
    respond(reload())

else:
    respond({'success': False, 'error_code': 400, 'error_msg': 'Unknown action'})
