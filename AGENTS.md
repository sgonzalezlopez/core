# Core development

- This repository is a shared submodule used by icetimetrack and inlinetimetrack.
- Keep session, authentication, and Mongoose changes compatible with both consumers.
- Run `node --test test/unit.test.cjs test/http.test.cjs test/service-routes.test.cjs` after code changes.
- Run `node --test test/mongo.test.cjs` with an isolated MongoDB server for session-store changes.
- Update consumer lockfiles and submodule references together when changing runtime dependencies.
