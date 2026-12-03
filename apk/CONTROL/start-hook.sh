#!/usr/bin/env sh
# SPDX-License-Identifier: MIT
#
# ------------------------------------------------------------------------------
. /usr/local/AppCentral/cappysan-prometheus/.env.install
cd ${APKG_PKG_DIR:-/nonexistent} || exit 1
. ${APKG_PKG_DIR}/env


# Configuration
# =============
# etc/, written in the package folder from prometheus.yml.dist, web.yml.dist,
# alerts.d/ and the settings of the ADM application (/usr/etc/cappysan.conf,
# sections [PROMETHEUS] and [PROMETHEUS:TARGETS]), cf: CONTROL/settings.py
/usr/local/bin/python3 ${APKG_PKG_DIR}/CONTROL/settings.py secure
/usr/local/bin/python3 ${APKG_PKG_DIR}/CONTROL/settings.py write || {
  logger "[${WHAT}] Error: could not write the configuration."
  exit 1
}
. ${APKG_PKG_DIR}/etc/env


# Data
# ====
# <storage_volume>/.@cappysan-prometheus/data, never removed
mkdir -p "${STORAGE_TSDB_PATH}" || exit 1
chown -R ${APKG_USER}:${APKG_GROUP} "${STORAGE_TSDB_PATH}"


# Binaries
# ========
# promtool isn't correctly linked during install since the file does not exist, fix that.
# A prometheus configuration can be checked with the following command:
#   promtool check config /usr/local/AppCentral/cappysan-prometheus/etc/prometheus.yml
ln -sf -T /usr/local/AppCentral/cappysan-prometheus/promtool /usr/local/bin/promtool


# Certbot
# =======
# Deploy hook, reloads Prometheus with the renewed certificate
/usr/local/bin/python3 ${APKG_PKG_DIR}/CONTROL/settings.py certbot-register


# Certificate
# ===========
# Copy of the default certificate of the NAS, readable by the prometheus user.
# Rebuilt at each start and reload, so also by the certbot deploy hook.
# The certificate and its chain: ssl.crt, then chain.crt (when present).
as_cert=/usr/builtin/etc/certificate
cat ${as_cert}/ssl.crt ${as_cert}/chain.crt > ${APKG_PKG_DIR}/ssl.crt 2>/dev/null
cp -f ${as_cert}/ssl.key ${APKG_PKG_DIR}/ssl.key
chmod 644 ${APKG_PKG_DIR}/ssl.crt
chmod 600 ${APKG_PKG_DIR}/ssl.key
chown ${APKG_USER}:${APKG_GROUP} ${APKG_PKG_DIR}/ssl.crt ${APKG_PKG_DIR}/ssl.key

exit 0
