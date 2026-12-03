#!/usr/bin/env sh
# SPDX-License-Identifier: MIT
#
# ------------------------------------------------------------------------------
# Save variables
APKG_PKG_DIR=/usr/local/AppCentral/${APKG_PKG_NAME}
APKG_PKG_SHORT_VER="${APKG_PKG_VER%-*}"
export APKG_PKG_VER APKG_PKG_SHORT_VER
env | grep APKG | grep -v APKG_PKG_STATUS \
  | grep -v " " | sort > ${APKG_PKG_DIR}/.env.install
# ------------------------------------------------------------------------------

cd ${APKG_PKG_DIR:-/nonexistent} || exit 1
if test -f ${APKG_PKG_DIR}/env; then
  . ${APKG_PKG_DIR}/env
fi

# Permissions
# ===========
# Ensure permissions are limited to root user for the application folder.
chown -R root:root ${APKG_PKG_DIR}


# User
# ====
if ! id "${APKG_USER}" >/dev/null 2>&1; then
  useradd -r -M -s /sbin/nologin -d ${APKG_PKG_DIR} -g ${APKG_GROUP} ${APKG_USER}
fi


# Download
# ========
APKG_TAR_FILE=/tmp/prometheus.tar.xz
URL="https://github.com/prometheus/prometheus/releases/download/v${APKG_PKG_SHORT_VER}/prometheus-${APKG_PKG_SHORT_VER}.linux-amd64.tar.gz"
wget --progress none -O ${APKG_TAR_FILE} "${URL}" || exit 1

# Replace application by new application: only the programs and their license,
# the sample prometheus.yml of the release is not used, cf: etc/prometheus.yml
APKG_TAR_DIR=/tmp/prometheus.install
rm -rf ${APKG_TAR_DIR}
mkdir -p ${APKG_TAR_DIR}
tar --strip-components=1 -xf ${APKG_TAR_FILE} -C ${APKG_TAR_DIR}/ || exit 1
for as_file in prometheus promtool LICENSE NOTICE; do
  cp -f ${APKG_TAR_DIR}/${as_file} "${APKG_PKG_DIR}"/ || exit 1
done
rm -rf ${APKG_TAR_DIR} ${APKG_TAR_FILE}


logger "[${WHAT}] Application installed."

# ------------------------------------------------------------------------------
exit 0
