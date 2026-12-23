# hbbs with the secure TCP key exchange

A build of the open-source RustDesk ID and relay servers (`hbbs`/`hbbr`) that lets
RustDesk apps **signed in to an account** connect.

## Why

When the RustDesk app (1.5 and later) is signed in, it asks hbbs for an encrypted
connection before every session and waits for hbbs to start a key exchange. The official
open-source hbbs (1.1.16, the latest release) never does, so connections fail with
"Failed to secure tcp: deadline has elapsed". Signed out, the app skips this step, which
is why connections only break after signing in. RustDesk Server Pro supports it.

## What it is

- Upstream [rustdesk-server](https://github.com/rustdesk/rustdesk-server) at the commit
  pinned in the [Dockerfile](Dockerfile): `master` from after 1.1.16, which includes
  upstream's later security fixes.
- Plus [rustdesk-server#744](https://github.com/rustdesk/rustdesk-server/pull/744) by
  afrowebster, rebased onto that commit: [patches/](patches/). The only change while
  rebasing is that it keeps master's message size limit. The pull request is not merged
  upstream yet.
- The exchange is the basic one (version 0), which current RustDesk apps accept.
  Apps that don't ask for it ignore the offer and work as before.
- The image has the official image's layout (`/usr/bin/hbbs`, `/usr/bin/hbbr`, data in
  `/root`), so it replaces `rustdesk/rustdesk-server` with no other changes.

## Use it

The image is published as `burnacid/rustdesk-server-kx` (linux/amd64): `latest`, and
`<upstream version>-kx<n>` per build, e.g. `1.1.17-kx1`. In your compose file, replace
`rustdesk/rustdesk-server:latest` with `burnacid/rustdesk-server-kx:latest` for both `hbbs`
and `hbbr`. Keep the same data folder, so hbbs keeps its key and your devices keep their
IDs. Then run `docker compose pull && docker compose up -d`.

To build it yourself instead:

```sh
docker build -t rustdesk-server-kx ./hbbs
```

Requirements:
- hbbs must use its own key pair: start it as `hbbs` with no `-k`, or with `-k _`. It then
  loads or creates `id_ed25519`. With `-k <public key>` it has no private key and can't
  sign the exchange.
- **Every RustDesk app needs that key in Settings → Network → Key** (the contents of
  `id_ed25519.pub`, also shown in RustDesk Manager under Settings → RustDesk client
  setup). An app with an empty Key field checks the exchange against RustDesk's public
  key and rejects it.

To check, sign in on one app and connect to another device. The hbbs log at debug level
(`RUST_LOG=debug`) shows "Tcp connection from … secured".

## Tests

```sh
docker build --target test ./hbbs
```

runs the pull request's tests for the exchange.

## Updating

Change `RUSTDESK_SERVER_COMMIT` in the Dockerfile, rebuild, and run the tests. Publish
with the next `-kx<n>` tag:

```sh
docker build --platform linux/amd64 -t burnacid/rustdesk-server-kx:1.1.17-kx2 -t burnacid/rustdesk-server-kx:latest ./hbbs
docker push burnacid/rustdesk-server-kx:1.1.17-kx2
docker push burnacid/rustdesk-server-kx:latest
```

If the patch no longer applies, rebase it onto the new commit. Once upstream merges a key
exchange and releases it, switch back to the official image and delete this folder.
