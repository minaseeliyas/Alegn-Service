# ALEGN — Public Visual Demo

A static front-end preview of ALEGN, showcasing products, local shops, categories and job opportunities.

## GitHub Pages
After enabling Pages with **GitHub Actions** and a successful workflow run, the site will be available at:
https://minaseeliyas.github.io/Alegn-Service/

## Demo limitations
This is a visual preview. Product listings, prices, shops and jobs are sample content. Search filters the sample product cards in the browser. Accounts, listing submissions, messaging, payments, moderation and live WordPress data are not connected.

The main ALEGN source repository remains separate and private.


## ALEGN Mobile (Android + iOS)

A native Expo + React Native application is being developed in [mobile/](mobile/). It uses the existing ALEGN Supabase project and a new marketplace listings/favorites migration.

- Mobile setup and build instructions: [mobile/README.md](mobile/README.md)
- Supabase mobile marketplace migration: [202612230001_mobile_marketplace.sql](supabase/migrations/202612230001_mobile_marketplace.sql)
- The website remains the existing web experience; the mobile app is a separate native client.
