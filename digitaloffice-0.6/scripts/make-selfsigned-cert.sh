#!/usr/bin/env bash
# Creates a self-signed certificate in ./certs for TESTING HTTPS only.
# Browsers will show a warning, and Google Sign-In will not work with it (Google needs a trusted HTTPS
# origin on a real hostname). For the pilot, use a trusted certificate for your hostname instead
# (internal CA, or Let's Encrypt via DNS-01 - works even when the host has a private IP).
#
#   ./scripts/make-selfsigned-cert.sh pilot.digitaloffice.local 10.131.162.134
set -euo pipefail
cd "$(dirname "$0")/.."
NAME="${1:-localhost}"
IP="${2:-127.0.0.1}"
mkdir -p certs
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
  -keyout certs/privkey.pem -out certs/fullchain.pem \
  -subj "/CN=${NAME}" \
  -addext "subjectAltName=DNS:${NAME},IP:${IP}"
chmod 600 certs/privkey.pem
echo "Created certs/fullchain.pem and certs/privkey.pem for ${NAME} / ${IP} (self-signed, testing only)."
