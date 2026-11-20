import fs from "fs";
import path from "path";

import { createApp, uploadsDirFor } from "./app.js";
import {
  adminEnabled,
  loadConfig,
  MIN_SESSION_SECRET_LENGTH,
} from "./config.js";
import { openDatabase } from "./db.js";
import { PostRepository } from "./posts/repository.js";
import { seedIfNeeded } from "./posts/seed.js";
import { log } from "./util/log.js";

const config = loadConfig();

fs.mkdirSync(config.dataDir, { recursive: true });

const db = openDatabase(path.join(config.dataDir, "site.db"));
const seeded = seedIfNeeded(db, config.seedDir, uploadsDirFor(config));
const posts = new PostRepository(db).count();

log(
  `[Data] ${config.dataDir} (${posts} posts${seeded ? `, ${seeded} imported from seed` : ""})`,
  { textColor: "green" },
);

if (!adminEnabled(config)) {
  log(
    `[Admin] Editor disabled: set ADMIN_PASSWORD_HASH (npm run hash-password -w backend) and SESSION_SECRET (${MIN_SESSION_SECRET_LENGTH}+ chars)`,
    { textColor: "orange" },
  );
}

if (!fs.existsSync(path.join(config.frontendDir, "index.html"))) {
  log(`[Frontend] No build at ${config.frontendDir}; serving the API only`, {
    textColor: "orange",
  });
}

const server = createApp({ config, db }).listen(config.port, () =>
  log(
    `[Express] Listening on port ${config.port} [http://localhost:${config.port}]`,
    { textColor: "blue" },
  ),
);

// Let in-flight requests finish and close the database cleanly on `docker stop`
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  });
}
