#!/usr/bin/env sh
# SPDX-License-Identifier: MIT
#
# Certbot deploy hook: reload Prometheus with the renewed certificate.
# Registered in /usr/etc/cappysan.conf, section [CERTBOT], key deploy.prometheus
#
. /usr/local/AppCentral/cappysan-prometheus/.env.install
cd ${APKG_PKG_DIR:-/nonexistent} || exit 1

if test -f "${APKG_PKG_DIR}/active"; then
  ./CONTROL/start-stop.sh reload
fi
exit 0
