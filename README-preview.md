# M7 local preview

The theme starts from Shopify Dawn. The local server renders the actual M7 Liquid homepage sections, CSS, JavaScript, and supplied media; it does not emulate a Shopify store.

```powershell
npm.cmd install --cache .npm-cache
npm.cmd run preview
```

Open http://127.0.0.1:9292/ for the storefront with an honest empty catalog, or http://127.0.0.1:9292/?demo=1 for the clearly labeled sample catalog. The sample products use only the supplied photographs and arbitrary USD prices. Demo variants, gallery crops, bag quantities, and blocked checkout are isolated local fixtures in `.preview/`; they never run in Shopify.

Local collections and search can display the sample catalog. The preview notice appears below the footer so the opening campaign uses the same viewport dimensions as the Shopify theme. The `/preview/product?handle=signature-watch&demo=1` and `/cart?demo=1` routes exercise fixture gallery crops, sizes, sold-out selection, and browser-local bag quantities. Checkout displays a connection-required message instead of initiating an order.

The server supports byte range requests for the original MP4 so desktop scroll seeking works locally. It binds to `0.0.0.0:9292`; a phone on the same network can open `http://<this-computer-LAN-IP>:9292/` if the firewall permits it.

To connect Shopify, install Shopify CLI, authenticate, and run `shopify theme dev --store your-store.myshopify.com` from this folder. Select real collections in the theme editor. Native Dawn product pages provide the real media gallery, variant picker, availability, add-to-cart, cart quantities, and Shopify checkout. Those flows, real currency/price data, and merchant shipping/returns/contact links require a connected Shopify store for verification.

No checkout or payment is possible in this local preview. `/health` reports the preview status.
