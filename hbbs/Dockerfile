# hbbs/hbbr from upstream rustdesk-server with the secure TCP key exchange added, so that
# RustDesk apps signed in to an account (via RustDesk Manager) can connect. Without it they
# fail with "Failed to secure tcp: deadline has elapsed". See hbbs/README.md.
#
#   docker build -t rustdesk-server-kx ./hbbs
#   docker build --target test ./hbbs     # also runs the key exchange tests
#
# Same layout as the official rustdesk/rustdesk-server image: hbbs and hbbr in /usr/bin,
# data in /root. It is a drop-in replacement in docker-compose.

# Upstream master with the security fixes after release 1.1.16. Change both values together
# and check that the patch still applies.
ARG RUSTDESK_SERVER_REPO=https://github.com/rustdesk/rustdesk-server
ARG RUSTDESK_SERVER_COMMIT=691a45e851f68fd7144d5936990a7f7eab9278b4

FROM rust:1-alpine AS source
ARG RUSTDESK_SERVER_REPO
ARG RUSTDESK_SERVER_COMMIT
# libsodium-sys builds libsodium with make; reqwest uses native-tls, so OpenSSL is linked in statically.
RUN apk add --no-cache git make musl-dev openssl-dev openssl-libs-static pkgconf
ENV OPENSSL_STATIC=1
WORKDIR /src
RUN git init -q . \
 && git remote add origin "$RUSTDESK_SERVER_REPO" \
 && git fetch -q --depth 1 origin "$RUSTDESK_SERVER_COMMIT" \
 && git -c advice.detachedHead=false checkout -q FETCH_HEAD \
 && git submodule update -q --init --depth 1 --recursive
# PR rustdesk/rustdesk-server#744 by afrowebster, rebased onto the commit above.
COPY patches/ /patches/
RUN for p in /patches/*.patch; do git apply --whitespace=nowarn "$p" || exit 1; done

FROM source AS test
RUN cargo test --locked --release --all-features tcp_key_exchange

FROM source AS build
RUN cargo build --locked --release --all-features --bin hbbs --bin hbbr \
 && strip target/release/hbbs target/release/hbbr

FROM busybox:stable
COPY --from=build /src/target/release/hbbs /usr/bin/hbbs
COPY --from=build /src/target/release/hbbr /usr/bin/hbbr
ENV HOME=/root
WORKDIR /root
EXPOSE 21115 21116 21116/udp 21117 21118 21119
LABEL org.opencontainers.image.description="RustDesk hbbs/hbbr with the secure TCP key exchange (rustdesk-server PR #744)"
