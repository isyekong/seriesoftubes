# Series of Tubes

**Build the internet, one tube at a time.** A free cartoon browser game about how
the internet really works. Play it at **[seriesoftubes.yuanli.moe](https://seriesoftubes.yuanli.moe)**.

> **Fork & Upstream Attribution / 仓库与上游版本说明**
> - [**Latest release / 最新正式版**](https://github.com/isyekong/seriesoftubes/releases/latest) · **Repository / 本仓库:** [isyekong/seriesoftubes](https://github.com/isyekong/seriesoftubes) · **Live Site / 在线游玩:** [seriesoftubes.yuanli.moe](https://seriesoftubes.yuanli.moe)
> - **Upstream / 原仓库:** [fjaeckel/seriesoftubes](https://github.com/fjaeckel/seriesoftubes) ([seriesoftub.es](https://seriesoftub.es), by Frederic Jung) · **Upstream Version / 上游版本:** `v5.21.0`

[English changelog](CHANGELOG.md) · [中文更新日志](CHANGELOG.zh-CN.md) · [运营中心上手指南](docs/operations.zh-CN.md) · [1.1.0 体验改版](docs/ux-1.1.0.md) · [发布与回退](docs/cn-release.md)

![Series of Tubes](site/images/og-image.png)

You start with one router in one city and grow into a transit-free Tier 1:

- **Customers:** home broadband ("eyeballs"), enterprises, hosting, L2VPNs, DDoS
  protection, high-frequency traders with latency budgets, AI GPU data centers and
  hyperscaler DCI deals. Some come with very specific requirements.
- **Interconnection:** IP transit billed on the 95th percentile, internet exchanges
  with route servers, open/selective/restrictive/paid peering, PNIs, embedded CDN
  caches, and NNI fabrics for virtual circuits and remote peering.
- **Infrastructure:** leased waves on real-world subsea cable systems,
  dark fiber (leased or self-built) lit with DWDM and ZR+ optics, router
  generations that cap your port speeds, and LAGs to bundle ports when one isn't enough.
- **Traffic engineering:** see exactly what fills each link (with separate L2/IP breakdown),
  tune link metrics and egress preferences, and route traders over the fastest path and
  backups the scenic way.
- **China & real-world realism:** realistic carrier names, calibrated latencies, China's seven
  international gateways (IGW), GFW transit rules, domestic/international ASN separation,
  provincial Broadnet & regional IDCs, compact city mode, and a unified self-built IX manager.
- **Cloud saves & built-in multiplayer:** optional D1 + R2 cloud saves with PoW signup, version
  snapshots, 3-way conflict resolution, and a zero-VPS Cloudflare Durable Objects multiplayer
  relay (`wss://seriesoftubes.yuanli.moe/fed`) with `/admin` governance.
- **Things break, constantly:** backhoes, sharks, fat fingers, route leaks, RPKI
  mishaps, DDoS, cooling failures, Red Sea and Baltic cable cuts, sanctions and
  sovereign internet drills.

See the [privacy page](https://seriesoftubes.yuanli.moe/privacy.html) for what the game keeps
on your device, what optional cloud saves store, and what Multimode servers see.

## Learn how it really works

This game simplifies a lot, and gets some things gloriously wrong on purpose. For
the real thing, go to **[How the Internet Works](https://tkjaer.github.io/how-the-internet-works/)**
by Thomas Kjær Aabo ([source](https://github.com/tkjaer/how-the-internet-works)):
an interactive, zoomable map that follows your data from Wi-Fi and copper to
undersea fiber, as the internet works today, in 2010 and in 1995, with simple or
technical explanations. If you enjoy Series of Tubes, you will learn more from
an hour there than from a year of laying cartoon fiber here.

## Multimode: play with others

Switch on **Play with others** when you start a new game, or join later from Multimode in the menu. Other players'
networks then show up in your world as places your customers want to reach, and you can do business with them:
peering, transit, PNIs, exchange ports, waves, capacity swaps and consortium cables. Deals are sealed end to end, so
the servers carrying them cannot read them. Leaderboards rank traffic, POPs, pies in the sky and customer cone, live
every 30 seconds, and your rank sits in the top bar.

The built-in official server, **Series of Tubes CN Official** (`wss://seriesoftubes.yuanli.moe/fed`), runs on
Cloudflare Durable Objects (site account login required, up to 5 active networks per account). Community servers
(including upstream's `wss://s1.seriesoftub.es/fed`) and manual `wss://` relay addresses are also supported.

## Playing locally

It is a single static page, assembled from the files in `src/` by a small Node script:

```sh
npm ci
npm run dev                   # http://localhost:8080
```

Progress is saved in your browser's local storage (with optional cloud sync on Cloudflare Workers + D1 + R2).
To try Multimode from a phone on your network, `npm run dev -- --https --host 0.0.0.0` serves a secure page
(browsers only sign Multimode records on one) and prints how to trust its certificate.

The game speaks Simplified Chinese, English, Italian, Portuguese, French, Spanish, German, Japanese and Korean. It follows your browser's language the first time
and remembers the one you pick under Settings or on the title screen.

## Host your own server

Multimode can run either on Cloudflare Workers + Durable Objects (see `wrangler.cloud.example.jsonc`) or on the
upstream Go relay (`relay/`):

```sh
git clone https://github.com/isyekong/seriesoftubes.git
cd seriesoftubes/relay
cp .env.example .env        # set RELAY_DOMAIN, LETSENCRYPT_EMAIL and RELAY_NAME
docker compose up -d --build
docker compose logs -f relay
```

The first start founds your server, gets the certificate and prints your server identity and an invite link. Back up
the operator key it tells you about: it is the control of your server, and there is no reset.

- **LAN party:** no domain needed. `relay lan` on one laptop makes a self-signed certificate, each device accepts it
  once and joins over the local network, no internet required ([LAN party](docs/HOSTING.md#lan-party)).
- **Monitoring:** Prometheus metrics (counts only, never addresses) and a
  [Grafana dashboard](relay/grafana/tubes-relay.json) to import.

**[How to host a server](docs/HOSTING.md)** walks through every path step by step: Docker Compose, a binary with
systemd, a home server, upgrades, backups and your privacy duties. [RELAY.md](docs/RELAY.md) is the relay's reference
and [the protocol](docs/FEDERATION-PROTOCOL.md) describes everything on the wire.

## Development

```sh
npm ci
npm run dev    # development server on localhost (--host to share): assembles src/ on every request, reloads on save
npm test       # headless tests: boot, geography, a year of play, every incident, every panel
npm run build  # writes the site to _site/, with version and date stamped in
npm run i18n:check  # lists text missing from (or stale in) the translations
npm run mcp    # the game as an MCP server, so an AI client can play and debug it, headless or in your tab (docs/MCP.md)
npm run perf -- --base-ref origin/main   # big-network benchmark against main (--browser: also in Chromium)
node scripts/fed-e2e.js --quick          # Multimode end to end: real relays, two servers, games in a browser
(cd relay && go test ./...)              # the relay (Go 1.27)
```

[ARCHITECTURE.md](docs/ARCHITECTURE.md) explains where the code lives and how a day of simulation runs, and
[FEDERATION-CLIENT.md](docs/FEDERATION-CLIENT.md) how the game talks to Multimode servers.

## Feedback & Issues

Bugs, feature requests and anything else that should not get lost go into a
**[GitHub issue](https://github.com/isyekong/seriesoftubes/issues/new/choose)**.

## Star history

<a href="https://star-history.com/#isyekong/seriesoftubes&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=isyekong/seriesoftubes&type=Date&theme=dark" />
    <img alt="Star history of isyekong/seriesoftubes" src="https://api.star-history.com/svg?repos=isyekong/seriesoftubes&type=Date" />
  </picture>
</a>

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md): be excellent to each other.

## License & Credits

- [MIT](LICENSE) — Original work © 2026 Frederic Jung ([fjaeckel/seriesoftubes](https://github.com/fjaeckel/seriesoftubes), upstream `v5.21.0`).
- Fork & China/Cloud/Durable Objects enhancements maintained at [isyekong/seriesoftubes](https://github.com/isyekong/seriesoftubes).
