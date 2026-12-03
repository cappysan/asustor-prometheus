#!/usr/local/bin/python3
# Prometheus UI CGI
# SPDX-License-Identifier: MIT
import json
import os
import re
import subprocess
import sys
from urllib.parse import parse_qs

sys.path.insert(0, '/usr/local/AppCentral/cappysan-prometheus/CONTROL')
import settings  # noqa: E402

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


# --- get handlers ---------------------------------------------------------

def tsdb_size(path):
    try:
        out = subprocess.check_output(['du', '-sb', path], stderr=subprocess.DEVNULL)
        return int(out.split()[0])
    except Exception:
        return 0


def get_settings():
    try:
        values  = settings.get_all()
        default = settings.default_volume()
    except RuntimeError as e:
        return {'success': False, 'error_msg': str(e)}
    result = dict(values)
    usage = {}
    for volume in settings.volumes():
        try:
            st = os.statvfs(volume)
            usage[volume] = [(st.f_blocks - st.f_bfree) * st.f_frsize, st.f_blocks * st.f_frsize]
        except Exception:
            pass
    result.update({
        'success':         True,
        'set':             settings.get_set(),
        'defaults':        settings.DEFAULTS,
        'volumes':         settings.volumes(),
        'volume_usage':    usage,
        'default_volume':  default,
        'tsdb_size_bytes': tsdb_size(settings.data_dir() + '/data'),
    })
    return result


def target_health():
    """Health of the targets, from the Prometheus API: {(scrape job, address): 'up'|'down'|'unknown'}"""
    import ssl
    import urllib.request

    values = settings.get_all()
    host, _, port = values['listen_address'].rpartition(':')
    if host in ('', '0.0.0.0', '[::]'):
        host = '127.0.0.1'
    scheme = 'https' if values['tls'].lower() == 'true' else 'http'
    context = ssl.create_default_context()
    context.check_hostname = False
    context.verify_mode = ssl.CERT_NONE
    try:
        url = '%s://%s:%s/api/v1/targets?state=active' % (scheme, host, port)
        with urllib.request.urlopen(url, timeout=2, context=context) as r:
            data = json.load(r)
    except Exception:
        return {}
    health = {}
    for t in data.get('data', {}).get('activeTargets', []):
        address = t.get('discoveredLabels', {}).get('__address__', '')
        health[(t.get('scrapePool', ''), address)] = t.get('health', 'unknown')
    return health


def check_target(params):
    """Health of a target that is not applied yet: fetch its metrics, as Prometheus would."""
    import ssl
    import urllib.request

    target = param(params, 'target').strip()
    scheme = param(params, 'scheme')
    if scheme not in settings.SCHEMES or not target or re.search(r'[\s"\'\\,/]', target):
        return {'success': True, 'health': 'unknown'}
    context = ssl.create_default_context()
    if scheme == 'httpx':
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
    url = '%s://%s/metrics' % ('http' if scheme == 'http' else 'https', target)
    try:
        with urllib.request.urlopen(url, timeout=3, context=context) as r:
            return {'success': True, 'health': 'up' if r.status == 200 else 'down'}
    except Exception:
        return {'success': True, 'health': 'down'}


def get_exporters():
    # The health is fetched separately, so the page is shown without waiting for Prometheus
    return {'success': True, 'targets': settings.get_targets()}


def get_health():
    health = target_health()
    targets = settings.get_targets()
    for t in targets:
        t['health'] = health.get(('%s-%s' % (t['job'], t['scheme']), t['target']), 'unknown')
    return {'success': True, 'targets': targets}


# --- set handlers ----------------------------------------------------------

def set_settings(params):
    # Only the settings of the applied tab are sent
    if 'storage_volume' in params and params['storage_volume'] not in settings.volumes():
        return {'success': False, 'error_msg': 'Invalid volume: %s' % params['storage_volume']}
    for key in ('rl_interval', 'rl_burst'):
        if key in params and params[key] and not params[key].isdigit():
            return {'success': False, 'error_msg': 'Invalid value: %s' % key}

    if 'scrape_timeout' in params:
        error = settings.check_scrape_timeout(params)
        if error:
            return {'success': False, 'error_msg': error}

    updates = {key: params[key] for key in settings.DEFAULTS if key in params}
    if 'tls' in params:
        updates['tls'] = 'true' if params['tls'] == '1' else 'false'
    settings.set_values(updates)
    return {'success': True}


def set_exporters(params):
    try:
        rows = json.loads(param(params, 'targets') or '[]')
    except ValueError:
        return {'success': False, 'error_msg': 'Invalid targets'}

    targets = []
    for row in rows:
        job = str(row.get('job', '')).strip().lower()
        target = str(row.get('target', '')).strip()
        scheme = str(row.get('scheme', '')).strip()

        if not settings.JOB_NAME_RE.match(job):
            return {'success': False, 'error_msg': 'Invalid job name: %s' % job}
        if not target or re.search(r'[\s"\'\\,]', target) or re.match(r'^https?://', target, re.IGNORECASE):
            return {'success': False, 'error_msg': 'Invalid target: %s' % target}
        if scheme not in settings.SCHEMES:
            return {'success': False, 'error_msg': 'Invalid scheme: %s' % scheme}
        targets.append({'job': job, 'target': target, 'scheme': scheme})

    settings.set_targets(targets)
    return {'success': True}


def restart():
    subprocess.Popen([START_STOP, 'restart'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True)
    return {'success': True}


def reload():
    subprocess.Popen([START_STOP, 'reload'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True)
    return {'success': True}


GET_HANDLERS = {
    'settings': get_settings,
    'exporters': get_exporters,
}

SET_HANDLERS = {
    'settings': set_settings,
    'exporters': set_exporters,
}


# Uptime
# ======
UPTIME_PID_FILE = '/var/run/prometheus.pid'


def daemon_uptime():
    """Seconds since the daemon started, or -1 when it is not running."""
    try:
        with open(UPTIME_PID_FILE) as f:
            pid = f.read().strip()
        if not pid.isdigit():
            return -1
        with open('/proc/{}/stat'.format(pid)) as f:
            # The command name may contain spaces: split after the closing parenthesis.
            start_ticks = int(f.read().rsplit(')', 1)[1].split()[19])
        with open('/proc/uptime') as f:
            sys_uptime = float(f.read().split()[0])
        return max(0, int(sys_uptime - start_ticks / os.sysconf('SC_CLK_TCK')))
    except Exception:
        return -1


PARAMS = get_params()
ACT = param(PARAMS, 'act')
TAB = param(PARAMS, 'tab')

if ACT == 'get':
    result = GET_HANDLERS[TAB]() if TAB in GET_HANDLERS else {'success': True}
    if TAB == 'settings':
        result['uptime'] = daemon_uptime()
    respond(result)

elif ACT == 'set':
    respond(SET_HANDLERS[TAB](PARAMS) if TAB in SET_HANDLERS else {'success': True})

elif ACT == 'restart':
    respond(restart())

elif ACT == 'status':
    respond({'success': True, 'uptime': daemon_uptime()})

elif ACT == 'reload':
    respond(reload())

elif ACT == 'health':
    respond(get_health())

elif ACT == 'check-target':
    respond(check_target(PARAMS))

else:
    respond({'success': False, 'error_code': 400, 'error_msg': 'Unknown action'})
