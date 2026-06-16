# V1 Acceptance Demo

Run the demo from the repository root:

```sh
npm run demo
```

The demo builds the v1 starter fixture corpus, writes and loads it through the Published Corpus Store, starts the HTTP runtime service, authenticates with a fixture Keycloak-style JWT, discovers the five starter Context Tools, retrieves football suspensions context, retrieves the generated payments-api service map, drills into the returned service-map document, and verifies metadata-only audit events.
