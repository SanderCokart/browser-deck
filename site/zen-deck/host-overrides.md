# Host overrides

Send a hostname to an IP you choose, like a hosts file for one tab or for all of
them. One tab can show staging while another shows production. The address, the
certificate check and the cookies stay those of the real site.

It is part of the Dev preset, and does nothing until you add a route.

<Shot name="host-popup" alt="Host overrides for a staging tab" width="440" />

## Add one

Open the editor with the ⇄ button beside the search field or from a tab's menu.
Give it an IP and one or more hostnames. `*.example.com` covers every subdomain.

You can also right-click any page: **Host overrides** → **Manage host overrides…**.
**Turn all off** is there too.

<Shot name="host-overrides-browser-menu" alt="Host overrides in Zen's page menu" width="400" />

## What happens to your traffic

It needs no helper program and no certificate, and nothing is decrypted. A small
relay inside Zen connects just the requests you chose to your IP.
[How that works](./privacy-and-security#host-overrides).
